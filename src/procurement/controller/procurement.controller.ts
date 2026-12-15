
import {
  Body,
  Controller,
  Get,
  Param,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';

import { BusinessMembershipGuard } from '../../auth/guards/business-membership.guard';
import { ProcurementService } from '../service/procurement.service';

@Controller('procurement')
@UseGuards(BusinessMembershipGuard)
export class ProcurementController {
  constructor(
    private readonly procurementService: ProcurementService,
  ) {}

  // GET /api/procurement/:businessId
  @Get(':businessId')
  async getProcurements(
    @Param('businessId') businessId: string,
    @Query('sourceType') sourceType?: string,
  ) {
    return this.procurementService.getProcurements(
      businessId,
      sourceType,
    );
  }

  // GET /api/procurement/:businessId/product/:productId
  @Get(':businessId/product/:productId')
  async getProductBatches(
    @Param('businessId') businessId: string,
    @Param('productId') productId: string,
  ) {
    return this.procurementService.getProductBatches(
      businessId,
      productId,
    );
  }

  // GET /api/procurement/:businessId/:id
  @Get(':businessId/:id')
  async getProcurement(
    @Param('businessId') businessId: string,
    @Param('id') id: string,
  ) {
    return this.procurementService.getProcurement(
      businessId,
      id,
    );
  }

  // POST /api/procurement/:businessId
  @Post(':businessId')
  async createProcurement(
    @Param('businessId') businessId: string,
    @Body() body: any,
  ) {
    return this.procurementService.createProcurement(
      businessId,
      body,
    );
  }
}
