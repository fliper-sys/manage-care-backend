import { Body, Controller, Get, HttpCode, Patch, Post, Req } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import type { Request } from 'express';
import { AuthService } from '../service/auth.service';
import { PasswordResetService } from '../service/password-reset.service';
import {
  ChangePasswordDto,
  ConfirmPasswordResetDto,
  CreateAuthDto,
  LoginAuthDto,
  LogoutDto,
  RefreshTokenDto,
  UpdateProfileDto,
  RequestPasswordResetDto,
} from '../dto/create-auth.dto';
import { Public } from '../decorators/public.decorator';
import { AuthTokenPayload } from '../interfaces/auth-token-payload.interface';

type AuthenticatedRequest = Request & { user: AuthTokenPayload };

@Controller('auth')
export class AuthController {
  constructor(
    private readonly authService: AuthService,
    private readonly passwordResetService: PasswordResetService,
  ) {}

  @Public()
  @Throttle({ default: { ttl: 60_000, limit: 10 } })
  @Post('signup')
  signup(@Body() createAuthDto: CreateAuthDto) {
    return this.authService.register(createAuthDto);
  }

  @Public()
  @Throttle({ default: { ttl: 60_000, limit: 10 } })
  @Post('register')
  register(@Body() createAuthDto: CreateAuthDto) {
    return this.authService.register(createAuthDto);
  }

  @Public()
  @Throttle({ default: { ttl: 60_000, limit: 10 } })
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
  @Patch('me')
  updateMe(@Req() req: AuthenticatedRequest, @Body() dto: UpdateProfileDto) {
    return this.authService.updateProfile(req.user.id, dto);
  }

  // Protected by the global JwtAuthGuard.
  @Post('logout')
  logout(@Req() req: AuthenticatedRequest, @Body() logoutDto: LogoutDto) {
    return this.authService.logout(req.user.id, logoutDto.refresh_token);
  }

  @Public()
  @HttpCode(200)
  @Throttle({ default: { ttl: 60_000, limit: 10 } })
  @Post('password-reset/request')
  requestPasswordReset(@Body() dto: RequestPasswordResetDto) {
    return this.passwordResetService.request(dto.email);
  }

  @Public()
  @HttpCode(200)
  @Throttle({ default: { ttl: 60_000, limit: 10 } })
  @Post('password-reset/confirm')
  async confirmPasswordReset(@Body() dto: ConfirmPasswordResetDto) {
    await this.passwordResetService.confirm(dto.token, dto.new_password);
    return { message: 'Password updated. Please sign in.' };
  }

  // Protected by the global JwtAuthGuard.
  @HttpCode(200)
  @Post('change-password')
  async changePassword(
    @Req() req: AuthenticatedRequest,
    @Body() dto: ChangePasswordDto,
  ) {
    await this.passwordResetService.changePassword(
      req.user.id,
      dto.current_password,
      dto.new_password,
    );
    return { message: 'Password updated. Please sign in again.' };
  }
}
