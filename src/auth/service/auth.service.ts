import {
  ConflictException,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { Prisma } from '@prisma/client';
import { compare, hash } from 'bcryptjs';
import { PrismaService } from '@app/common/database-module/PrismaModule/services/prisma.service';
import { CreateAuthDto, LoginAuthDto } from '../dto/create-auth.dto';
import { UpdateAuthDto } from '../dto/update-auth.dto';
import { AuthTokenPayload } from '../interfaces/auth-token-payload.interface';

@Injectable()
export class AuthService {
  private readonly defaultRole = 'staff';

  constructor(
    private readonly prismaService: PrismaService,
    private readonly jwtService: JwtService,
  ) {}

  create(createAuthDto: CreateAuthDto) {
    void createAuthDto;
    return 'This action adds a new auth';
  }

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

  async login(loginAuthDto: LoginAuthDto) {
    const email = loginAuthDto.email.trim().toLowerCase();
    const profile = await this.prismaService.profiles.findUnique({
      where: { email },
      select: {
        id: true,
        email: true,
        password_hash: true,
        is_active: true,
        is_deleted: true,
      },
    });

    if (
      !profile ||
      !profile.password_hash ||
      profile.is_active === false ||
      profile.is_deleted === true ||
      !(await compare(loginAuthDto.password, profile.password_hash))
    ) {
      throw new UnauthorizedException('Invalid email or password');
    }

    return this.createAuthResponse({
      id: profile.id,
      email: profile.email ?? email,
      role: this.defaultRole,
    });
  }

  logout() {
    return { message: 'Logged out successfully. Discard the access token.' };
  }

  private async createAuthResponse(user: AuthTokenPayload) {
    const accessToken = await this.signAccessToken(user);
    return {
      access_token: accessToken,
      user,
    };
  }

  signAccessToken(user: AuthTokenPayload): Promise<string> {
    return this.jwtService.signAsync({
      id: user.id,
      email: user.email,
      role: user.role,
    });
  }

  findAll() {
    return `This action returns all auth`;
  }

  findOne(id: number) {
    return `This action returns a #${id} auth`;
  }

  update(id: number, updateAuthDto: UpdateAuthDto) {
    void updateAuthDto;
    return `This action updates a #${id} auth`;
  }

  remove(id: number) {
    return `This action removes a #${id} auth`;
  }
}
