
import {
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Post,
  Query,
  Req,
  UseGuards,
} from '@nestjs/common';
import { Request } from 'express';

import { InventoryAlertsService } from '../service/inventory-alerts.service';
import { BusinessMembershipGuard } from '../../auth/guards/business-membership.guard';

interface AuthenticatedRequest extends Request {
  user: {
    id: string;
  };
}

@Controller('inventory-alerts')
@UseGuards(BusinessMembershipGuard)
export class InventoryAlertsController {
  constructor(
    private readonly inventoryAlertsService: InventoryAlertsService,
  ) {}

  /**
   * GET /inventory-alerts/:businessId/expiry?days=30
   * Expired and soon-to-expire products and batches.
   */
  @Get(':businessId/expiry')
  async findExpiring(
    @Param('businessId', ParseUUIDPipe) businessId: string,
    @Query('days') days?: string,
  ) {
    const parsed = Number.parseInt(days ?? '30', 10);
    const safeDays = Number.isFinite(parsed)
      ? Math.min(Math.max(parsed, 0), 365)
      : 30;
    return this.inventoryAlertsService.findExpiring(businessId, safeDays);
  }

  /**
   * GET /inventory-alerts/:businessId
   * List current low-stock alerts.
   */
  @Get(':businessId')
  async findByBusiness(
    @Param('businessId', ParseUUIDPipe) businessId: string,
  ) {
    return this.inventoryAlertsService.findByBusiness(
      businessId,
    );
  }

  /**
   * POST /inventory-alerts/:businessId/:productId/acknowledge
   * Acknowledge a product's current inventory alert.
   */
  @Post(':businessId/:productId/acknowledge')
  async acknowledge(
    @Param('businessId', ParseUUIDPipe) businessId: string,
    @Param('productId', ParseUUIDPipe) productId: string,
    @Req() req: AuthenticatedRequest,
  ) {
    return this.inventoryAlertsService.acknowledge(
      businessId,
      productId,
      req.user.id,
    );
  }
}
