import { Test, TestingModule } from '@nestjs/testing';
import { ConflictException, UnauthorizedException } from '@nestjs/common';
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

type Profile = {
  id: string;
  email: string | null;
  password_hash?: string | null;
  is_active?: boolean | null;
  is_deleted?: boolean | null;
};

type FindUniqueArgs = {
  where: { email: string };
  select?: Record<string, boolean>;
};

type CreateArgs = {
  data: { email: string; password_hash: string };
  select: Record<string, boolean>;
};

describe('AuthService', () => {
  let service: AuthService;
  let signAsync: jest.Mock;
  let savedEmail: string;
  let savedPasswordHash: string;
  let profiles: {
    findUnique: jest.Mock<Promise<Profile | null>, [FindUniqueArgs]>;
    create: jest.Mock<Promise<Pick<Profile, 'id' | 'email'>>, [CreateArgs]>;
  };

  beforeEach(async () => {
    signAsync = jest.fn().mockResolvedValue('signed-token');
    savedEmail = '';
    savedPasswordHash = '';
    profiles = {
      findUnique: jest.fn<Promise<Profile | null>, [FindUniqueArgs]>(),
      create: jest.fn<Promise<Pick<Profile, 'id' | 'email'>>, [CreateArgs]>(),
    };
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        AuthService,
        { provide: PrismaService, useValue: { profiles } },
        { provide: JwtService, useValue: { signAsync } },
      ],
    }).compile();
    service = module.get<AuthService>(AuthService);
  });

  it('registers with normalized email, hashed password, and a server-assigned role', async () => {
    profiles.findUnique.mockResolvedValue(null);
    profiles.create.mockImplementation(({ data }) => {
      savedEmail = data.email;
      savedPasswordHash = data.password_hash;
      return Promise.resolve({ id: 'user-id', email: data.email });
    });

    const result = await service.register({
      email: ' User@Example.com ',
      password: 'correct horse battery staple',
      role: 'admin',
    });

    expect(profiles.create).toHaveBeenCalledTimes(1);
    expect(savedEmail).toBe('user@example.com');
    await expect(
      compare('correct horse battery staple', savedPasswordHash),
    ).resolves.toBe(true);
    expect(result).toEqual({
      access_token: 'signed-token',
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

  it('authenticates an active profile and returns a signed token', async () => {
    const passwordHash = await hash('correct horse battery staple', 4);
    profiles.findUnique.mockResolvedValue({
      id: 'user-id',
      email: 'user@example.com',
      password_hash: passwordHash,
      is_active: true,
      is_deleted: false,
    });

    await expect(
      service.login({
        email: ' USER@example.com ',
        password: 'correct horse battery staple',
      }),
    ).resolves.toEqual({
      access_token: 'signed-token',
      user: { id: 'user-id', email: 'user@example.com', role: 'staff' },
    });
  });

  it('rejects invalid credentials', async () => {
    profiles.findUnique.mockResolvedValue(null);

    await expect(
      service.login({ email: 'user@example.com', password: 'wrong' }),
    ).rejects.toBeInstanceOf(UnauthorizedException);
  });

  it('returns a logout confirmation', () => {
    expect(service.logout()).toEqual({
      message: 'Logged out successfully. Discard the access token.',
    });
  });

  it('signs an access token with the user id, email, and role', async () => {
    const user = { id: 'user-id', email: 'user@example.com', role: 'staff' };

    await expect(service.signAccessToken(user)).resolves.toBe('signed-token');
    expect(signAsync).toHaveBeenCalledWith(user);
  });
});
