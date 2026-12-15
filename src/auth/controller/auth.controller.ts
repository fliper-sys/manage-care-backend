import { Body, Controller, Get, Post, Req } from '@nestjs/common';
import type { Request } from 'express';
import { AuthService } from '../service/auth.service';
import {
  CreateAuthDto,
  LoginAuthDto,
  LogoutDto,
  RefreshTokenDto,
} from '../dto/create-auth.dto';
import { Public } from '../decorators/public.decorator';
import { AuthTokenPayload } from '../interfaces/auth-token-payload.interface';

type AuthenticatedRequest = Request & { user: AuthTokenPayload };

@Controller('auth')
export class AuthController {
  constructor(private readonly authService: AuthService) {}

  @Public()
  @Post('signup')
  signup(@Body() createAuthDto: CreateAuthDto) {
    return this.authService.register(createAuthDto);
  }

  @Public()
  @Post('register')
  register(@Body() createAuthDto: CreateAuthDto) {
    return this.authService.register(createAuthDto);
  }

  @Public()
  @Post('login')
  login(@Body() loginAuthDto: LoginAuthDto) {
    return this.authService.login(loginAuthDto);
  }

  // The refresh token itself is the credential, so no bearer token is needed.
  @Public()
  @Post('refresh')
  refresh(@Body() refreshTokenDto: RefreshTokenDto) {
    return this.authService.refresh(refreshTokenDto);
  }

  // Protected by the global JwtAuthGuard.
  @Get('me')
  me(@Req() req: AuthenticatedRequest) {
    return this.authService.me(req.user.id);
  }

  // Protected by the global JwtAuthGuard.
  @Post('logout')
  logout(@Req() req: AuthenticatedRequest, @Body() logoutDto: LogoutDto) {
    return this.authService.logout(req.user.id, logoutDto.refresh_token);
  }
}
