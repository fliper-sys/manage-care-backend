/* eslint-disable @typescript-eslint/no-unsafe-assignment, @typescript-eslint/no-unsafe-member-access, @typescript-eslint/no-unsafe-call, @typescript-eslint/no-unsafe-argument */
import { createHash } from 'crypto';
import { BadRequestException, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { compare, hash } from 'bcryptjs';
import { MailService } from './mail.service';
import { PasswordResetService } from './password-reset.service';

jest.mock(
  '@app/common/database-module/PrismaModule/services/prisma.service',
  () => ({ PrismaService: class PrismaService {} }),
);

jest.mock('@nestjs/config', () => ({ ConfigService: class ConfigService {} }));

const sha256 = (v: string) => createHash('sha256').update(v).digest('hex');

describe('PasswordResetService', () => {
  let service: PasswordResetService;
  let send: jest.Mock;
  let prisma: any;
  let tx: any;

  const activeProfile = {
    id: 'user-id',
    email: 'user@example.com',
    full_name: 'Ada',
  };

  beforeEach(() => {
    send = jest.fn().mockResolvedValue(true);
    tx = {
      profiles: { update: jest.fn() },
      workers: { update: jest.fn() },
      managecare_workers: { update: jest.fn() },
      refresh_tokens: { deleteMany: jest.fn() },
      password_reset_tokens: { updateMany: jest.fn() },
    };
    prisma = {
      profiles: {
        findFirst: jest.fn().mockResolvedValue(null),
        findUnique: jest.fn(),
      },
      workers: {
        findMany: jest.fn().mockResolvedValue([]),
        findFirst: jest.fn().mockResolvedValue(null),
        findUnique: jest.fn(),
      },
      managecare_workers: {
        findMany: jest.fn().mockResolvedValue([]),
        findFirst: jest.fn().mockResolvedValue(null),
        findUnique: jest.fn(),
      },
      password_reset_tokens: {
        findFirst: jest.fn().mockResolvedValue(null),
        findUnique: jest.fn(),
        create: jest.fn().mockResolvedValue({}),
        updateMany: jest.fn().mockResolvedValue({ count: 1 }),
      },
      $transaction: jest.fn((fn: (t: unknown) => unknown) => fn(tx)),
    };
    const config = {
      get: (k: string) =>
        k === 'PASSWORD_RESET_URL'
          ? 'https://app.example.com/reset'
          : undefined,
    } as unknown as ConfigService;
    service = new PasswordResetService(
      prisma,
      { send } as unknown as MailService,
      config,
    );
  });

  describe('request', () => {
    it('emails a link and stores only the token hash', async () => {
      prisma.profiles.findFirst.mockResolvedValue(activeProfile);

      const result = await service.request(' User@Example.com ');

      expect(result.message).toMatch(/If an account exists/);
      const stored = prisma.password_reset_tokens.create.mock.calls[0][0].data;
      const mail = send.mock.calls[0][0];
      const rawToken = decodeURIComponent(mail.text.match(/token=([^\s]+)/)[1]);
      expect(stored.token).toBe(sha256(rawToken));
      expect(stored.token).not.toBe(rawToken);
      expect(stored.user_id).toBe('user-id');
      expect(mail.to).toBe('user@example.com');
    });

    it('gives the same answer for an unknown email and sends nothing', async () => {
      const result = await service.request('nobody@example.com');

      expect(result.message).toMatch(/If an account exists/);
      expect(send).not.toHaveBeenCalled();
      expect(prisma.password_reset_tokens.create).not.toHaveBeenCalled();
    });

    it('does not send again inside the cooldown window', async () => {
      prisma.profiles.findFirst.mockResolvedValue(activeProfile);
      prisma.password_reset_tokens.findFirst.mockResolvedValue({
        token: 'recent',
      });

      await service.request('user@example.com');

      expect(send).not.toHaveBeenCalled();
    });
  });

  describe('confirm', () => {
    it('sets the new password and signs the account out everywhere', async () => {
      prisma.password_reset_tokens.findUnique.mockResolvedValue({
        user_id: 'user-id',
      });
      prisma.profiles.findFirst.mockResolvedValue(activeProfile);

      await service.confirm('raw-token', 'new password 1');

      expect(
        prisma.password_reset_tokens.updateMany.mock.calls[0][0].where.token,
      ).toBe(sha256('raw-token'));
      const data = tx.profiles.update.mock.calls[0][0].data;
      await expect(compare('new password 1', data.password_hash)).resolves.toBe(
        true,
      );
      expect(tx.refresh_tokens.deleteMany).toHaveBeenCalledWith({
        where: { user_id: 'user-id' },
      });
    });

    it('updates a worker account when the token belongs to one', async () => {
      prisma.password_reset_tokens.findUnique.mockResolvedValue({
        user_id: 'worker-id',
      });
      prisma.workers.findFirst.mockResolvedValue({
        id: 'worker-id',
        email: 'w@example.com',
        full_name: 'Bayo',
      });

      await service.confirm('raw-token', 'new password 1');

      expect(tx.workers.update).toHaveBeenCalledTimes(1);
      expect(tx.profiles.update).not.toHaveBeenCalled();
    });

    it('rejects a token that is unknown, used, or expired', async () => {
      prisma.password_reset_tokens.updateMany.mockResolvedValue({ count: 0 });

      await expect(
        service.confirm('bad', 'new password 1'),
      ).rejects.toBeInstanceOf(BadRequestException);
      expect(prisma.$transaction).not.toHaveBeenCalled();
    });

    it('rejects a valid token whose account is no longer active', async () => {
      prisma.password_reset_tokens.findUnique.mockResolvedValue({
        user_id: 'gone',
      });

      await expect(
        service.confirm('raw-token', 'new password 1'),
      ).rejects.toBeInstanceOf(BadRequestException);
      expect(prisma.$transaction).not.toHaveBeenCalled();
    });
  });

  describe('changePassword', () => {
    it('changes the password when the current one is right', async () => {
      prisma.profiles.findFirst.mockResolvedValue(activeProfile);
      prisma.profiles.findUnique.mockResolvedValue({
        password_hash: await hash('old password', 4),
      });

      await service.changePassword('user-id', 'old password', 'new password 1');

      expect(tx.profiles.update).toHaveBeenCalledTimes(1);
      expect(tx.refresh_tokens.deleteMany).toHaveBeenCalledWith({
        where: { user_id: 'user-id' },
      });
    });

    it('rejects a wrong current password without changing anything', async () => {
      prisma.profiles.findFirst.mockResolvedValue(activeProfile);
      prisma.profiles.findUnique.mockResolvedValue({
        password_hash: await hash('old password', 4),
      });

      await expect(
        service.changePassword('user-id', 'wrong', 'new password 1'),
      ).rejects.toBeInstanceOf(UnauthorizedException);
      expect(prisma.$transaction).not.toHaveBeenCalled();
    });
  });
});
