import { Module } from '@nestjs/common';
import { CustomersService } from './service/customers.service';
import { CustomersController } from './controller/customers.controller';
import { PrismaModule } from '@app/common/database-module/PrismaModule/prisma.module';
import { AuthModule } from '../auth/auth.module';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { BusinessMembershipGuard } from '../auth/guards/business-membership.guard';

@Module({
  imports: [PrismaModule, AuthModule],
  controllers: [CustomersController],
  providers: [CustomersService, JwtAuthGuard, BusinessMembershipGuard],
})
export class CustomersModule {}
