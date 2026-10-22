import { Test, TestingModule } from '@nestjs/testing';
import { JwtService } from '@nestjs/jwt';
import { PrismaService } from '@app/common';
import { AuthService } from './auth.service';

jest.mock('@app/common', () => ({
  PrismaService: class PrismaService {},
}));

describe('AuthService', () => {
  let service: AuthService;
  let signAsync: jest.Mock;

  beforeEach(async () => {
    signAsync = jest.fn().mockResolvedValue('signed-token');
    const jwtServiceMock = {
      signAsync,
    };
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        AuthService,
        { provide: PrismaService, useValue: {} },
        { provide: JwtService, useValue: jwtServiceMock },
      ],
    }).compile();
    service = module.get<AuthService>(AuthService);
    service = module.get<AuthService>(AuthService);
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });

  it('signs an access token with the user id, email, and role', async () => {
    const user = { id: 'user-id', email: 'user@example.com', role: 'staff' };

    await expect(service.signAccessToken(user)).resolves.toBe('signed-token');
    expect(signAsync).toHaveBeenCalledWith(user);
  });
});
