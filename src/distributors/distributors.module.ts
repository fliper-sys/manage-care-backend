import { Module } from '@nestjs/common';
import { DistributorsService } from './service/distributors.service';
import { DistributorsController } from './controller/distributors.controller';
import { PrismaModule } from '@app/common/database-module/PrismaModule/prisma.module';
import { AuthModule } from '../auth/auth.module';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { BusinessMembershipGuard } from '../auth/guards/business-membership.guard';

@Module({
  imports: [PrismaModule, AuthModule],
  controllers: [DistributorsController],
  providers: [DistributorsService, JwtAuthGuard, BusinessMembershipGuard],
})
export class DistributorsModule {}
