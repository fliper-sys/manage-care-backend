import { Module } from '@nestjs/common';
import { ExpensesService } from './service/expenses.service';
import { ExpensesController } from './controller/expenses.controller';

@Module({
  controllers: [ExpensesController],
  providers: [ExpensesService],
})
export class ExpensesModule {}
