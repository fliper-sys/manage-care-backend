import { Module } from '@nestjs/common';
import { ExpensesService } from './service/expenses.service';
import { ExpensesController } from './controller/expenses.controller';
import { PrismaModule } from '@app/common/database-module/PrismaModule/prisma.module';

@Module({
  imports: [
    PrismaModule,
  ],
  controllers: [ExpensesController],
  providers: [ExpensesService],
  exports: [ExpensesService],
})
export class ExpensesModule {}
