
import {
  Body,
  Controller,
  Get,
  Param,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';

import { ReturnsService } from '../service/returns.service';

import { BusinessMembershipGuard } from '../../auth/guards/business-membership.guard';

@Controller('returns')
@UseGuards(BusinessMembershipGuard)
export class ReturnsController {
  constructor(
    private readonly returnsService: ReturnsService,
  ) {}

  // ============================================================
  // GET /api/returns/:businessId
  // List returns, optionally filtered by saleId
  // ============================================================

  @Get(':businessId')
  findReturns(
    @Param('businessId') businessId: string,
    @Query('saleId') saleId?: string,
    @Query('limit') limit?: string,
    @Query('offset') offset?: string,
  ) {
    const parsedLimit = Math.min(
      Math.max(parseInt(limit || '50', 10) || 50, 1),
      100,
    );

    const parsedOffset = Math.max(
      parseInt(offset || '0', 10) || 0,
      0,
    );

    return this.returnsService.findReturns(
      businessId,
      saleId,
      parsedLimit,
      parsedOffset,
    );
  }

  // ============================================================
  // POST /api/returns/:businessId
  // Process a return/refund
  // ============================================================

  @Post(':businessId')
  createReturn(
    @Param('businessId') businessId: string,
    @Body() body: any,
  ) {
    return this.returnsService.createReturn(
      businessId,
      body,
    );
  }
}
