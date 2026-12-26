import { randomBytes } from 'crypto';
import {
  BadRequestException,
  ConflictException,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { Prisma } from '@prisma/client';
import { compare, hash } from 'bcryptjs';
import { PrismaService } from '@app/common/database-module/PrismaModule/services/prisma.service';
import {
  CreateAuthDto,
  LoginAuthDto,
  RefreshTokenDto,
} from '../dto/create-auth.dto';
import { AuthTokenPayload } from '../interfaces/auth-token-payload.interface';

interface LoginCandidate {
  id: string;
  email: string | null;
  passwordHash: string | null;
}

@Injectable()
export class AuthService {
  private readonly defaultRole = 'staff';

  // Must match the `expiresIn` configured for JwtModule in AuthModule.
  private readonly accessTokenTtlSeconds = 60 * 60;
  private readonly refreshTokenTtlMs = 30 * 24 * 60 * 60 * 1000;

  constructor(
    private readonly prismaService: PrismaService,
    private readonly jwtService: JwtService,
  ) {}

  async register(createAuthDto: CreateAuthDto) {
    const email = createAuthDto.email.trim().toLowerCase();
    const existingProfile = await this.prismaService.profiles.findUnique({
      where: { email },
      select: { id: true },
    });

    if (existingProfile) {
      throw new ConflictException('An account with this email already exists');
    }

    const passwordHash = await hash(createAuthDto.password, 10);
    let profile: { id: string; email: string | null };

    try {
      profile = await this.prismaService.profiles.create({
        data: {
          email,
          password_hash: passwordHash,
        },
        select: { id: true, email: true },
      });
    } catch (error) {
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === 'P2002'
      ) {
        throw new ConflictException(
          'An account with this email already exists',
        );
      }
      throw error;
    }

    return this.createAuthResponse({
      id: profile.id,
      email: profile.email ?? email,
      role: this.defaultRole,
    });
  }

  /**
   * The same email can belong to more than one kind of account (an owner's
   * profile and a worker row created for them by a business, or an internal
   * ManageCare staff member). Every matching account is a candidate and the
   * password decides which one is meant.
   */
  async login(loginAuthDto: LoginAuthDto) {
    const email = loginAuthDto.email.trim().toLowerCase();
    const candidates = await this.findLoginCandidates(email);

    for (const candidate of candidates) {
      if (
        candidate.passwordHash &&
        (await compare(loginAuthDto.password, candidate.passwordHash))
      ) {
        return this.createAuthResponse({
          id: candidate.id,
          email: candidate.email ?? email,
          role: this.defaultRole,
        });
      }
    }

    throw new UnauthorizedException('Invalid email or password');
  }

  /**
   * Exchanges a refresh token for a new access token. Refresh tokens are
   * single-use: the presented token is deleted and a new one is issued.
   */
  async refresh(refreshTokenDto: RefreshTokenDto) {
    const token = refreshTokenDto.refresh_token;
    const stored = await this.prismaService.refresh_tokens.findUnique({
      where: { token },
    });

    if (!stored) {
      throw new UnauthorizedException('Invalid refresh token');
    }

    // Delete first so a token can only ever be redeemed once, even when two
    // requests race. If another request already deleted it, count is 0.
    const { count } = await this.prismaService.refresh_tokens.deleteMany({
      where: { token },
    });

    if (count === 0 || stored.expires_at.getTime() <= Date.now()) {
      throw new UnauthorizedException('Invalid refresh token');
    }

    const account = await this.findActiveAccountById(stored.user_id);
    if (!account) {
      throw new UnauthorizedException('Invalid refresh token');
    }

    return this.createAuthResponse({
      id: account.id,
      email: account.email,
      role: this.defaultRole,
    });
  }

  /** The signed-in account's own details, whatever kind of account it is. */
  /** Lets a signed-in user edit their own name, phone, photo and PIN. */
  async updateProfile(
    userId: string,
    dto: { full_name?: string; phone_number?: string; photo_url?: string; pin?: string },
  ) {
    const data: Record<string, string> = {};
    for (const key of ['full_name', 'phone_number', 'photo_url', 'pin'] as const) {
      if (dto[key] !== undefined) data[key] = dto[key];
    }
    if (Object.keys(data).length === 0) {
      throw new BadRequestException('Nothing to update');
    }
    await this.prismaService.profiles.update({ where: { id: userId }, data });
    return this.me(userId);
  }

  async me(userId: string) {
    const profile = await this.prismaService.profiles.findUnique({
      where: { id: userId },
      select: {
        id: true,
        email: true,
        full_name: true,
        phone_number: true,
        photo_url: true,
        current_business_id: true,
        is_active: true,
        is_deleted: true,
      },
    });

    if (profile && profile.is_active !== false && profile.is_deleted !== true) {
      return {
        account_type: 'profile',
        id: profile.id,
        email: profile.email,
        full_name: profile.full_name,
        phone_number: profile.phone_number,
        photo_url: profile.photo_url,
        current_business_id: profile.current_business_id,
      };
    }

    const worker = await this.prismaService.workers.findUnique({
      where: { id: userId },
      select: {
        id: true,
        email: true,
        full_name: true,
        phone: true,
        role: true,
        business_id: true,
        permissions: true,
        is_active: true,
      },
    });

    if (worker && worker.is_active !== false) {
      return {
        account_type: 'worker',
        id: worker.id,
        email: worker.email,
        full_name: worker.full_name,
        phone_number: worker.phone,
        role: worker.role,
        business_id: worker.business_id,
        permissions: worker.permissions,
      };
    }

    const staff = await this.prismaService.managecare_workers.findUnique({
      where: { id: userId },
      select: {
        id: true,
        email: true,
        name: true,
        phone: true,
        role: true,
        is_active: true,
      },
    });

    if (staff && staff.is_active === true) {
      return {
        account_type: 'managecare_worker',
        id: staff.id,
        email: staff.email,
        full_name: staff.name,
        phone_number: staff.phone,
        role: staff.role,
      };
    }

    throw new UnauthorizedException('Account not found');
  }

  /**
   * Revokes the given refresh token for this user. Access tokens cannot be
   * revoked and stay valid until they expire, so clients must also discard
   * them.
   */
  async logout(userId?: string, refreshToken?: string) {
    if (userId && refreshToken) {
      await this.prismaService.refresh_tokens.deleteMany({
        where: { token: refreshToken, user_id: userId },
      });
    }

    return { message: 'Logged out successfully. Discard the access token.' };
  }

  private async findLoginCandidates(email: string): Promise<LoginCandidate[]> {
    const emailMatch = { equals: email, mode: 'insensitive' as const };

    const [profile, workers, staff] = await Promise.all([
      this.prismaService.profiles.findFirst({
        where: { email: emailMatch },
        select: {
          id: true,
          email: true,
          password_hash: true,
          is_active: true,
          is_deleted: true,
        },
      }),
      this.prismaService.workers.findMany({
        // is_active is nullable; a null value means active.
        where: { email: emailMatch, OR: [{ is_active: true }, { is_active: null }] },
        select: { id: true, email: true, password_hash: true },
      }),
      this.prismaService.managecare_workers.findMany({
        where: { email: emailMatch, is_active: true },
        select: { id: true, email: true, password_hash: true },
      }),
    ]);

    const candidates: LoginCandidate[] = [];

    if (profile && profile.is_active !== false && profile.is_deleted !== true) {
      candidates.push({
        id: profile.id,
        email: profile.email,
        passwordHash: profile.password_hash,
      });
    }

    for (const row of [...workers, ...staff]) {
      candidates.push({
        id: row.id,
        email: row.email,
        passwordHash: row.password_hash,
      });
    }

    return candidates;
  }

  private async findActiveAccountById(
    userId: string,
  ): Promise<{ id: string; email: string } | null> {
    const profile = await this.prismaService.profiles.findUnique({
      where: { id: userId },
      select: { id: true, email: true, is_active: true, is_deleted: true },
    });
    if (
      profile?.email &&
      profile.is_active !== false &&
      profile.is_deleted !== true
    ) {
      return { id: profile.id, email: profile.email };
    }

    const worker = await this.prismaService.workers.findUnique({
      where: { id: userId },
      select: { id: true, email: true, is_active: true },
    });
    if (worker?.email && worker.is_active !== false) {
      return { id: worker.id, email: worker.email };
    }

    const staff = await this.prismaService.managecare_workers.findUnique({
      where: { id: userId },
      select: { id: true, email: true, is_active: true },
    });
    if (staff?.email && staff.is_active === true) {
      return { id: staff.id, email: staff.email };
    }

    return null;
  }

  private async createAuthResponse(user: AuthTokenPayload) {
    const accessToken = await this.signAccessToken(user);
    const refreshToken = await this.issueRefreshToken(user.id);
    return {
      access_token: accessToken,
      token_type: 'bearer',
      expires_in: this.accessTokenTtlSeconds,
      refresh_token: refreshToken,
      user,
    };
  }

  private async issueRefreshToken(userId: string): Promise<string> {
    const token = randomBytes(32).toString('hex');
    await this.prismaService.refresh_tokens.create({
      data: {
        token,
        user_id: userId,
        expires_at: new Date(Date.now() + this.refreshTokenTtlMs),
      },
    });
    return token;
  }

  signAccessToken(user: AuthTokenPayload): Promise<string> {
    return this.jwtService.signAsync({
      id: user.id,
      email: user.email,
      role: user.role,
    });
  }
}
