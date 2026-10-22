import { ExecutionContext, UnauthorizedException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { JwtAuthGuard } from './jwt-auth.guard';

describe('JwtAuthGuard', () => {
  const payload = {
    id: 'user-id',
    email: 'user@example.com',
    role: 'staff',
  };
  let request: {
    headers: { authorization?: string };
    user?: typeof payload;
  };
  let jwtService: JwtService;
  let guard: JwtAuthGuard;
  let context: ExecutionContext;

  beforeEach(async () => {
    request = { headers: { authorization: 'Bearer valid-token' } };
    jwtService = new JwtService({ secret: 'test-secret' });
    request.headers.authorization = `Bearer ${await jwtService.signAsync(payload)}`;
    guard = new JwtAuthGuard(jwtService);
    context = {
      switchToHttp: () => ({
        getRequest: () => request,
      }),
    } as ExecutionContext;
  });

  it('verifies a bearer token and attaches its identity claims to the request', async () => {
    await expect(guard.canActivate(context)).resolves.toBe(true);

    expect(request.user).toEqual(expect.objectContaining(payload));
  });

  it('rejects requests without a bearer token', async () => {
    request.headers.authorization = undefined;

    await expect(guard.canActivate(context)).rejects.toBeInstanceOf(
      UnauthorizedException,
    );
  });

  it('rejects tokens that do not contain all required identity claims', async () => {
    request.headers.authorization = `Bearer ${await jwtService.signAsync({
      id: payload.id,
    })}`;

    await expect(guard.canActivate(context)).rejects.toBeInstanceOf(
      UnauthorizedException,
    );
  });
});
