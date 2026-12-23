import { createHash, randomBytes } from 'crypto';
import {
  BadRequestException,
  Injectable,
  Logger,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { compare, hash } from 'bcryptjs';
import { PrismaService } from '@app/common/database-module/PrismaModule/services/prisma.service';
import { MailService } from './mail.service';

const RESET_TOKEN_TTL_MS = 4 * 60 * 60 * 1000;
const RESET_REQUEST_COOLDOWN_MS = 60 * 1000;

type AccountTable = 'profiles' | 'workers' | 'managecare_workers';

interface AccountRef {
  table: AccountTable;
  id: string;
  email: string;
  name: string | null;
}

const sha256 = (value: string) =>
  createHash('sha256').update(value).digest('hex');

@Injectable()
export class PasswordResetService {
  private readonly logger = new Logger(PasswordResetService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly mail: MailService,
    private readonly config: ConfigService,
  ) {}

  /**
   * Emails a single-use reset link. The response never says whether the
   * address belongs to an account, so it cannot be used to probe for users.
   */
  async request(rawEmail: string) {
    const email = rawEmail.trim().toLowerCase();
    const accounts = await this.findActiveAccountsByEmail(email);
    const baseUrl = this.config.get<string>('PASSWORD_RESET_URL');

    for (const account of accounts) {
      if (!baseUrl) {
        this.logger.warn('PASSWORD_RESET_URL is not set; reset email skipped');
        break;
      }

      const recent = await this.prisma.password_reset_tokens.findFirst({
        where: {
          user_id: account.id,
          used_at: null,
          created_at: { gt: new Date(Date.now() - RESET_REQUEST_COOLDOWN_MS) },
        },
        select: { token: true },
      });
      if (recent) {
        continue;
      }

      const token = randomBytes(32).toString('base64url');
      await this.prisma.password_reset_tokens.create({
        data: {
          // Only the hash is stored, so a database leak cannot be replayed.
          token: sha256(token),
          user_id: account.id,
          expires_at: new Date(Date.now() + RESET_TOKEN_TTL_MS),
        },
      });

      const separator = baseUrl.includes('?') ? '&' : '?';
      const link = `${baseUrl}${separator}token=${encodeURIComponent(token)}`;
      await this.mail.send({
        to: account.email,
        subject: 'Reset your ManageCare password',
        text: `Hi${account.name ? ` ${account.name}` : ''},\n\nUse this link to reset your password. It works once and expires in 4 hours:\n${link}\n\nIf you did not ask for this, you can ignore this email.`,
        html: `<p>Hi${account.name ? ` ${escapeHtml(account.name)}` : ''},</p><p>Use this link to reset your password. It works once and expires in 4 hours.</p><p><a href="${link}">Reset password</a></p><p>If you did not ask for this, you can ignore this email.</p>`,
      });
    }

    return {
      message:
        'If an account exists for that email, a reset link has been sent.',
    };
  }

  async confirm(token: string, newPassword: string) {
    const tokenHash = sha256(token);

    // Claim the token first. updateMany with used_at = null makes redeeming
    // atomic, so two concurrent requests cannot both succeed.
    const claimed = await this.prisma.password_reset_tokens.updateMany({
      where: {
        token: tokenHash,
        used_at: null,
        expires_at: { gt: new Date() },
      },
      data: { used_at: new Date() },
    });
    if (claimed.count !== 1) {
      throw new BadRequestException('This reset link is invalid or expired');
    }

    const row = await this.prisma.password_reset_tokens.findUnique({
      where: { token: tokenHash },
      select: { user_id: true },
    });
    const account = row && (await this.findActiveAccountById(row.user_id));
    if (!account) {
      throw new BadRequestException('This reset link is invalid or expired');
    }

    await this.setPassword(account, newPassword);
  }

  async changePassword(
    userId: string,
    currentPassword: string,
    newPassword: string,
  ) {
    const account = await this.findActiveAccountById(userId);
    const passwordHash = account && (await this.readPasswordHash(account));
    if (
      !account ||
      !passwordHash ||
      !(await compare(currentPassword, passwordHash))
    ) {
      throw new UnauthorizedException('Current password is incorrect');
    }

    await this.setPassword(account, newPassword);
  }

  /** Sets the password and signs the account out everywhere. */
  private async setPassword(account: AccountRef, newPassword: string) {
    const passwordHash = await hash(newPassword, 10);

    await this.prisma.$transaction(async (tx) => {
      const data = { password_hash: passwordHash, updated_at: new Date() };
      if (account.table === 'profiles') {
        await tx.profiles.update({ where: { id: account.id }, data });
      } else if (account.table === 'workers') {
        await tx.workers.update({ where: { id: account.id }, data });
      } else {
        await tx.managecare_workers.update({ where: { id: account.id }, data });
      }
      await tx.refresh_tokens.deleteMany({ where: { user_id: account.id } });
      await tx.password_reset_tokens.updateMany({
        where: { user_id: account.id, used_at: null },
        data: { used_at: new Date() },
      });
    });
  }

  private async readPasswordHash(account: AccountRef): Promise<string | null> {
    const select = { password_hash: true } as const;
    if (account.table === 'profiles') {
      return (
        (
          await this.prisma.profiles.findUnique({
            where: { id: account.id },
            select,
          })
        )?.password_hash ?? null
      );
    }
    if (account.table === 'workers') {
      return (
        (
          await this.prisma.workers.findUnique({
            where: { id: account.id },
            select,
          })
        )?.password_hash ?? null
      );
    }
    return (
      (
        await this.prisma.managecare_workers.findUnique({
          where: { id: account.id },
          select,
        })
      )?.password_hash ?? null
    );
  }

  private async findActiveAccountsByEmail(
    email: string,
  ): Promise<AccountRef[]> {
    const emailMatch = { equals: email, mode: 'insensitive' as const };
    const [profile, workers, staff] = await Promise.all([
      this.prisma.profiles.findFirst({
        where: {
          email: emailMatch,
          is_active: { not: false },
          is_deleted: { not: true },
        },
        select: { id: true, email: true, full_name: true },
      }),
      this.prisma.workers.findMany({
        where: { email: emailMatch, is_active: { not: false } },
        select: { id: true, email: true, full_name: true },
      }),
      this.prisma.managecare_workers.findMany({
        where: { email: emailMatch, is_active: true },
        select: { id: true, email: true, name: true },
      }),
    ]);

    const accounts: AccountRef[] = [];
    if (profile?.email) {
      accounts.push({
        table: 'profiles',
        id: profile.id,
        email: profile.email,
        name: profile.full_name,
      });
    }
    for (const w of workers) {
      if (w.email)
        accounts.push({
          table: 'workers',
          id: w.id,
          email: w.email,
          name: w.full_name,
        });
    }
    for (const s of staff) {
      if (s.email)
        accounts.push({
          table: 'managecare_workers',
          id: s.id,
          email: s.email,
          name: s.name,
        });
    }
    return accounts;
  }

  private async findActiveAccountById(id: string): Promise<AccountRef | null> {
    const profile = await this.prisma.profiles.findFirst({
      where: { id, is_active: { not: false }, is_deleted: { not: true } },
      select: { id: true, email: true, full_name: true },
    });
    if (profile) {
      return {
        table: 'profiles',
        id,
        email: profile.email ?? '',
        name: profile.full_name,
      };
    }
    const worker = await this.prisma.workers.findFirst({
      where: { id, is_active: { not: false } },
      select: { id: true, email: true, full_name: true },
    });
    if (worker) {
      return {
        table: 'workers',
        id,
        email: worker.email ?? '',
        name: worker.full_name,
      };
    }
    const staff = await this.prisma.managecare_workers.findFirst({
      where: { id, is_active: true },
      select: { id: true, email: true, name: true },
    });
    if (staff) {
      return {
        table: 'managecare_workers',
        id,
        email: staff.email ?? '',
        name: staff.name,
      };
    }
    return null;
  }
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}
