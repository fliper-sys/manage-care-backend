import { Module } from '@nestjs/common';
import { DrinkService } from './service/drink.service';
import { DrinkController } from './controller/drink.controller';
import { PrismaModule } from '@app/common/database-module/PrismaModule/prisma.module';
import { AuthModule } from '../auth/auth.module';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { BusinessMembershipGuard } from '../auth/guards/business-membership.guard';
import { BusinessPermissionGuard } from '../auth/guards/business-permission.guard';

@Module({
  imports: [PrismaModule, AuthModule],
  controllers: [DrinkController],
  providers: [
    DrinkService,
    JwtAuthGuard,
    BusinessMembershipGuard,
    BusinessPermissionGuard,
  ],
})
export class DrinkModule {}
