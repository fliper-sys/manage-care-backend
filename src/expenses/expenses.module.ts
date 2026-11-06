import { Module } from '@nestjs/common';
import { ExpensesService } from './service/expenses.service';
import { ExpensesController } from './controller/expenses.controller';
import { PrismaModule } from '@app/common/database-module/PrismaModule/prisma.module';
import { AuthModule } from '../auth/auth.module';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { BusinessMembershipGuard } from '../auth/guards/business-membership.guard';

@Module({
  imports: [PrismaModule, AuthModule],
  controllers: [ExpensesController],
  providers: [ExpensesService, JwtAuthGuard, BusinessMembershipGuard],
  exports: [ExpensesService],
})
export class ExpensesModule {}
