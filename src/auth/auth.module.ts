import { Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { APP_GUARD } from '@nestjs/core';
import { JwtModule } from '@nestjs/jwt';
import { PrismaModule } from '@app/common/database-module/PrismaModule/prisma.module';
import { AuthService } from './service/auth.service';
import { MailService } from './service/mail.service';
import { PasswordResetService } from './service/password-reset.service';
import { AuthController } from './controller/auth.controller';
import { JwtAuthGuard } from './guards/jwt-auth.guard';
import { BusinessPermissionGuard } from './guards/business-permission.guard';
import { BusinessMembershipGuard } from './guards/business-membership.guard';
import { BusinessOwnerGuard } from './guards/business-owner.guard';
import { BusinessReadAccessGuard } from './guards/business-read-access.guard';
import { PumpReviewManagerGuard } from './guards/pump-review-manager.guard';
import { CashTotalsAdminGuard } from './guards/cash-totals-admin.guard';
import { PlatformAdminGuard } from './guards/platform-admin.guard';

@Module({
  imports: [
    PrismaModule,
    JwtModule.registerAsync({
      imports: [ConfigModule],
      inject: [ConfigService],
      useFactory: (configService: ConfigService) => ({
        secret: configService.getOrThrow<string>('JWT_SECRET'),
        signOptions: {
          algorithm: 'HS256',
          expiresIn: '1h',
        },
      }),
    }),
  ],
  controllers: [AuthController],
  providers: [
    AuthService,
    MailService,
    PasswordResetService,
    JwtAuthGuard,
    // Every route requires a valid bearer token unless it is marked @Public().
    { provide: APP_GUARD, useClass: JwtAuthGuard },
    BusinessMembershipGuard,
    BusinessPermissionGuard,
    BusinessOwnerGuard,
    BusinessReadAccessGuard,
    PumpReviewManagerGuard,
    CashTotalsAdminGuard,
    PlatformAdminGuard,
  ],
  exports: [
    JwtModule,
    JwtAuthGuard,
    BusinessMembershipGuard,
    BusinessPermissionGuard,
    BusinessOwnerGuard,
    BusinessReadAccessGuard,
  ],
})
export class AuthModule {}
