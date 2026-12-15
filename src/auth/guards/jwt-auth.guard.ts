import {
  CanActivate,
  ExecutionContext,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { JwtService } from '@nestjs/jwt';
import { Request } from 'express';
import { IS_PUBLIC_KEY } from '../decorators/public.decorator';
import { AuthTokenPayload } from '../interfaces/auth-token-payload.interface';

type AuthenticatedRequest = Request & { user?: AuthTokenPayload };

@Injectable()
export class JwtAuthGuard implements CanActivate {
  constructor(
    private readonly jwtService: JwtService,
    private readonly reflector: Reflector,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const isPublic = this.reflector.getAllAndOverride<boolean>(IS_PUBLIC_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (isPublic) {
      return true;
    }

    const request = context.switchToHttp().getRequest<AuthenticatedRequest>();
    const authorization = request.headers.authorization;
    const bearerToken = authorization?.match(/^Bearer\s+(\S+)$/i)?.[1];

    if (!bearerToken) {
      throw new UnauthorizedException('A bearer token is required');
    }

    let payload: object;
    try {
      payload = await this.jwtService.verifyAsync<Record<string, unknown>>(
        bearerToken,
        { algorithms: ['HS256'] },
      );
    } catch {
      throw new UnauthorizedException('The bearer token is invalid or expired');
    }

    if (!isAuthTokenPayload(payload)) {
      throw new UnauthorizedException('The bearer token has invalid claims');
    }

    request.user = payload;
    return true;
  }
}

function isAuthTokenPayload(payload: unknown): payload is AuthTokenPayload {
  if (typeof payload !== 'object' || payload === null) {
    return false;
  }

  const claims = payload as Record<string, unknown>;
  return (
    typeof claims.id === 'string' &&
    claims.id.length > 0 &&
    typeof claims.email === 'string' &&
    claims.email.length > 0 &&
    typeof claims.role === 'string' &&
    claims.role.length > 0
  );
}
