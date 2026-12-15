
import {
  Body,
  Controller,
  Get,
  Param,
  Patch,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';

import { BusinessMembershipGuard } from '../../auth/guards/business-membership.guard';
import { ReordersService } from '../service/reorders.service';

@Controller('reorders')
@UseGuards(BusinessMembershipGuard)
export class ReordersController {
  constructor(
    private readonly reordersService: ReordersService,
  ) {}

  // GET /api/reorders/:businessId
  @Get(':businessId')
  async getReorders(
    @Param('businessId') businessId: string,
    @Query('status') status?: string,
  ) {
    return this.reordersService.getReorders(
      businessId,
      status,
    );
  }

  // POST /api/reorders/:businessId
  @Post(':businessId')
  async createReorder(
    @Param('businessId') businessId: string,
    @Body() body: any,
  ) {
    return this.reordersService.createReorder(
      businessId,
      body,
    );
  }

  // PATCH /api/reorders/:businessId/:id/receive
  @Patch(':businessId/:id/receive')
  async receiveReorder(
    @Param('businessId') businessId: string,
    @Param('id') id: string,
  ) {
    return this.reordersService.receiveReorder(
      businessId,
      id,
    );
  }
}
