
import {
  Controller,
  Get,
  Post,
  Delete,
  Param,
  Query,
  Body,
  UseGuards,
  ParseUUIDPipe,
} from '@nestjs/common';

import { ExpensesService } from '../service/expenses.service';
import { CreateExpenseDto } from '../dto/create-expense.dto';
import { QueryExpensesDto } from '../dto/create-expense.dto';

// Replace this import with the actual business membership
// guard used in your ManageCare backend.
import { BusinessMembershipGuard } from '../../auth/guards/business-membership.guard';

@Controller('api/expenses')
@UseGuards(BusinessMembershipGuard)
export class ExpensesController {
  constructor(
    private readonly expensesService: ExpensesService,
  ) {}

  @Get(':businessId/summary')
  getSummary(
    @Param('businessId', ParseUUIDPipe) businessId: string,
    @Query('period') period?: string,
  ) {
    return this.expensesService.getSummary(
      businessId,
      period as 'today' | 'week' | 'month',
    );
  }

  @Get(':businessId')
  findAll(
    @Param('businessId', ParseUUIDPipe) businessId: string,
    @Query() query: QueryExpensesDto,
  ) {
    return this.expensesService.findAll(businessId, query);
  }

  @Post(':businessId')
  create(
    @Param('businessId', ParseUUIDPipe) businessId: string,
    @Body() dto: CreateExpenseDto,
  ) {
    return this.expensesService.create(businessId, dto);
  }

  @Delete(':businessId/:id')
  remove(
    @Param('businessId', ParseUUIDPipe) businessId: string,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.expensesService.remove(businessId, id);
  }
}
