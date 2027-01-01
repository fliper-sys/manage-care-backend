import { Test, TestingModule } from '@nestjs/testing';
import {
  BadRequestException,
  ConflictException,
  UnauthorizedException,
} from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { PrismaService } from '@app/common/database-module/PrismaModule/services/prisma.service';
import { compare, hash } from 'bcryptjs';
import { AuthService } from './auth.service';

jest.mock(
  '@app/common/database-module/PrismaModule/services/prisma.service',
  () => ({
    PrismaService: class PrismaService {},
  }),
);

// The service only needs the error class from the generated client, so the
// spec does not depend on `prisma generate` having been run.
jest.mock('@prisma/client', () => ({
  Prisma: {
    PrismaClientKnownRequestError: class PrismaClientKnownRequestError extends Error {
      code = '';
    },
  },
}));

const PASSWORD = 'correct horse battery staple';

describe('AuthService', () => {
  let service: AuthService;
  let signAsync: jest.Mock;
  let savedEmail: string;
  let savedPasswordHash: string;
  let profiles: {
    findUnique: jest.Mock;
    findFirst: jest.Mock;
    create: jest.Mock;
    update: jest.Mock;
  };
  let workers: { findMany: jest.Mock; findUnique: jest.Mock };
  let managecareWorkers: { findMany: jest.Mock; findUnique: jest.Mock };
  let refreshTokens: {
    create: jest.Mock;
    findUnique: jest.Mock;
    deleteMany: jest.Mock;
  };

  beforeEach(async () => {
    signAsync = jest.fn().mockResolvedValue('signed-token');
    savedEmail = '';
    savedPasswordHash = '';
    profiles = {
      findUnique: jest.fn().mockResolvedValue(null),
      findFirst: jest.fn().mockResolvedValue(null),
      create: jest.fn(),
      update: jest.fn().mockResolvedValue({}),
    };
    workers = {
      findMany: jest.fn().mockResolvedValue([]),
      findUnique: jest.fn().mockResolvedValue(null),
    };
    managecareWorkers = {
      findMany: jest.fn().mockResolvedValue([]),
      findUnique: jest.fn().mockResolvedValue(null),
    };
    refreshTokens = {
      create: jest.fn().mockResolvedValue({}),
      findUnique: jest.fn().mockResolvedValue(null),
      deleteMany: jest.fn().mockResolvedValue({ count: 1 }),
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        AuthService,
        {
          provide: PrismaService,
          useValue: {
            profiles,
            workers,
            managecare_workers: managecareWorkers,
            refresh_tokens: refreshTokens,
          },
        },
        { provide: JwtService, useValue: { signAsync } },
      ],
    }).compile();
    service = module.get<AuthService>(AuthService);
  });

  it('registers with normalized email, hashed password, and a server-assigned role', async () => {
    profiles.create.mockImplementation(
      ({ data }: { data: { email: string; password_hash: string } }) => {
        savedEmail = data.email;
        savedPasswordHash = data.password_hash;
        return Promise.resolve({ id: 'user-id', email: data.email });
      },
    );

    const result = await service.register({
      email: ' User@Example.com ',
      password: PASSWORD,
      role: 'admin',
    });

    expect(profiles.create).toHaveBeenCalledTimes(1);
    expect(savedEmail).toBe('user@example.com');
    await expect(compare(PASSWORD, savedPasswordHash)).resolves.toBe(true);
    expect(result).toEqual({
      access_token: 'signed-token',
      token_type: 'bearer',
      expires_in: 3600,
      refresh_token: expect.any(String),
      user: { id: 'user-id', email: 'user@example.com', role: 'staff' },
    });
    expect(signAsync).toHaveBeenCalledWith({
      id: 'user-id',
      email: 'user@example.com',
      role: 'staff',
    });
  });

  it('rejects registration for an existing email', async () => {
    profiles.findUnique.mockResolvedValue({
      id: 'existing-user',
      email: 'user@example.com',
    });

    await expect(
      service.register({ email: 'user@example.com', password: 'password' }),
    ).rejects.toBeInstanceOf(ConflictException);
    expect(profiles.create).not.toHaveBeenCalled();
  });

  it('authenticates an active profile and returns tokens', async () => {
    profiles.findFirst.mockResolvedValue({
      id: 'user-id',
      email: 'user@example.com',
      password_hash: await hash(PASSWORD, 4),
      is_active: true,
      is_deleted: false,
    });

    const result = await service.login({
      email: ' USER@example.com ',
      password: PASSWORD,
    });

    expect(result).toEqual({
      access_token: 'signed-token',
      token_type: 'bearer',
      expires_in: 3600,
      refresh_token: expect.any(String),
      user: { id: 'user-id', email: 'user@example.com', role: 'staff' },
    });
    expect(refreshTokens.create).toHaveBeenCalledTimes(1);
    const stored = refreshTokens.create.mock.calls[0][0].data;
    expect(stored.user_id).toBe('user-id');
    expect(stored.token).toBe(result.refresh_token);
    expect(stored.expires_at.getTime()).toBeGreaterThan(Date.now());
  });

  it('authenticates a worker account that is not a profile', async () => {
    workers.findMany.mockResolvedValue([
      {
        id: 'worker-id',
        email: 'worker@example.com',
        password_hash: await hash(PASSWORD, 4),
      },
    ]);

    const result = await service.login({
      email: 'worker@example.com',
      password: PASSWORD,
    });

    expect(result.user).toEqual({
      id: 'worker-id',
      email: 'worker@example.com',
      role: 'staff',
    });
  });

  it('authenticates internal ManageCare staff', async () => {
    managecareWorkers.findMany.mockResolvedValue([
      {
        id: 'staff-id',
        email: 'staff@example.com',
        password_hash: await hash(PASSWORD, 4),
      },
    ]);

    const result = await service.login({
      email: 'staff@example.com',
      password: PASSWORD,
    });

    expect(result.user.id).toBe('staff-id');
  });

  it('lets the password pick the account when one email matches several', async () => {
    profiles.findFirst.mockResolvedValue({
      id: 'owner-id',
      email: 'shared@example.com',
      password_hash: await hash('owner password', 4),
      is_active: true,
      is_deleted: false,
    });
    workers.findMany.mockResolvedValue([
      {
        id: 'worker-id',
        email: 'shared@example.com',
        password_hash: await hash('worker password', 4),
      },
    ]);

    const asWorker = await service.login({
      email: 'shared@example.com',
      password: 'worker password',
    });
    const asOwner = await service.login({
      email: 'shared@example.com',
      password: 'owner password',
    });

    expect(asWorker.user.id).toBe('worker-id');
    expect(asOwner.user.id).toBe('owner-id');
  });

  it('does not let a deactivated profile log in', async () => {
    profiles.findFirst.mockResolvedValue({
      id: 'user-id',
      email: 'user@example.com',
      password_hash: await hash(PASSWORD, 4),
      is_active: false,
      is_deleted: false,
    });

    await expect(
      service.login({ email: 'user@example.com', password: PASSWORD }),
    ).rejects.toBeInstanceOf(UnauthorizedException);
  });

  it('rejects invalid credentials', async () => {
    await expect(
      service.login({ email: 'user@example.com', password: 'wrong' }),
    ).rejects.toBeInstanceOf(UnauthorizedException);
    expect(refreshTokens.create).not.toHaveBeenCalled();
  });

  describe('refresh', () => {
    const activeProfile = {
      id: 'user-id',
      email: 'user@example.com',
      is_active: true,
      is_deleted: false,
    };

    it('rotates a valid refresh token', async () => {
      refreshTokens.findUnique.mockResolvedValue({
        token: 'old-token',
        user_id: 'user-id',
        expires_at: new Date(Date.now() + 60_000),
      });
      profiles.findUnique.mockResolvedValue(activeProfile);

      const result = await service.refresh({ refresh_token: 'old-token' });

      expect(refreshTokens.deleteMany).toHaveBeenCalledWith({
        where: { token: 'old-token' },
      });
      expect(result.user).toEqual({
        id: 'user-id',
        email: 'user@example.com',
        role: 'staff',
      });
      expect(result.refresh_token).not.toBe('old-token');
    });

    it('rejects an unknown refresh token', async () => {
      await expect(
        service.refresh({ refresh_token: 'nope' }),
      ).rejects.toBeInstanceOf(UnauthorizedException);
    });

    it('rejects an expired refresh token', async () => {
      refreshTokens.findUnique.mockResolvedValue({
        token: 'old-token',
        user_id: 'user-id',
        expires_at: new Date(Date.now() - 1000),
      });
      profiles.findUnique.mockResolvedValue(activeProfile);

      await expect(
        service.refresh({ refresh_token: 'old-token' }),
      ).rejects.toBeInstanceOf(UnauthorizedException);
      expect(refreshTokens.create).not.toHaveBeenCalled();
    });

    it('rejects a token that another request already redeemed', async () => {
      refreshTokens.findUnique.mockResolvedValue({
        token: 'old-token',
        user_id: 'user-id',
        expires_at: new Date(Date.now() + 60_000),
      });
      refreshTokens.deleteMany.mockResolvedValue({ count: 0 });
      profiles.findUnique.mockResolvedValue(activeProfile);

      await expect(
        service.refresh({ refresh_token: 'old-token' }),
      ).rejects.toBeInstanceOf(UnauthorizedException);
    });

    it('rejects a token whose account is no longer active', async () => {
      refreshTokens.findUnique.mockResolvedValue({
        token: 'old-token',
        user_id: 'user-id',
        expires_at: new Date(Date.now() + 60_000),
      });
      profiles.findUnique.mockResolvedValue({
        ...activeProfile,
        is_active: false,
      });

      await expect(
        service.refresh({ refresh_token: 'old-token' }),
      ).rejects.toBeInstanceOf(UnauthorizedException);
    });
  });

  describe('me', () => {
    it('returns the profile for a profile account', async () => {
      profiles.findUnique.mockResolvedValue({
        id: 'user-id',
        email: 'user@example.com',
        full_name: 'Ada',
        phone_number: '123',
        photo_url: null,
        current_business_id: 'biz-id',
        is_active: true,
        is_deleted: false,
      });

      await expect(service.me('user-id')).resolves.toMatchObject({
        account_type: 'profile',
        id: 'user-id',
        current_business_id: 'biz-id',
      });
    });

    it('returns the worker for a worker account', async () => {
      workers.findUnique.mockResolvedValue({
        id: 'worker-id',
        email: 'worker@example.com',
        full_name: 'Bayo',
        phone: '456',
        role: 'cashier',
        business_id: 'biz-id',
        permissions: {},
        is_active: true,
      });

      await expect(service.me('worker-id')).resolves.toMatchObject({
        account_type: 'worker',
        role: 'cashier',
        business_id: 'biz-id',
      });
    });

    it('rejects an unknown account', async () => {
      await expect(service.me('missing')).rejects.toBeInstanceOf(
        UnauthorizedException,
      );
    });
  });

  describe('logout', () => {
    it('revokes only the given refresh token for that user', async () => {
      await expect(service.logout('user-id', 'some-token')).resolves.toEqual({
        message: 'Logged out successfully. Discard the access token.',
      });
      expect(refreshTokens.deleteMany).toHaveBeenCalledWith({
        where: { token: 'some-token', user_id: 'user-id' },
      });
    });

    it('still succeeds when no refresh token is supplied', async () => {
      await expect(service.logout('user-id')).resolves.toEqual({
        message: 'Logged out successfully. Discard the access token.',
      });
      expect(refreshTokens.deleteMany).not.toHaveBeenCalled();
    });
  });

  it('signs an access token with the user id, email, and role', async () => {
    const user = { id: 'user-id', email: 'user@example.com', role: 'staff' };

    await expect(service.signAccessToken(user)).resolves.toBe('signed-token');
    expect(signAsync).toHaveBeenCalledWith(user);
  });

  describe('updateProfile', () => {
    it('updates only the fields that were sent', async () => {
      jest.spyOn(service, 'me').mockResolvedValue({ id: 'u1' } as never);
      await service.updateProfile('u1', { photo_url: 'https://x/y.png' });
      expect(profiles.update).toHaveBeenCalledWith({
        where: { id: 'u1' },
        data: { photo_url: 'https://x/y.png' },
      });
    });

    it('rejects an empty update', async () => {
      await expect(service.updateProfile('u1', {})).rejects.toBeInstanceOf(
        BadRequestException,
      );
      expect(profiles.update).not.toHaveBeenCalled();
    });
  });
});
