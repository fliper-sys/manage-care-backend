
import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Post,
  Put,
  UseGuards,
} from '@nestjs/common';

import { StoresService } from '../service/stores.service';

import { BusinessMembershipGuard } from '../../auth/guards/business-membership.guard';
import { BusinessOwnerGuard } from '../../auth/guards/business-owner.guard';

@Controller('stores')
@UseGuards(BusinessMembershipGuard)
export class StoresController {
  constructor(
    private readonly storesService: StoresService,
  ) {}

  // ============================================================
  // GET /api/stores/:businessId
  // List active stores
  // ============================================================

  @Get(':businessId')
  findStores(
    @Param('businessId') businessId: string,
  ) {
    return this.storesService.findStores(businessId);
  }

  // ============================================================
  // POST /api/stores/:businessId
  // Create store (owner only)
  // ============================================================

  @Post(':businessId')
  @UseGuards(BusinessOwnerGuard)
  createStore(
    @Param('businessId') businessId: string,
    @Body() body: any,
  ) {
    return this.storesService.createStore(
      businessId,
      body,
    );
  }

  // ============================================================
  // PUT /api/stores/:businessId/:id
  // Update store (owner only)
  // ============================================================

  @Put(':businessId/:id')
  @UseGuards(BusinessOwnerGuard)
  updateStore(
    @Param('businessId') businessId: string,
    @Param('id') id: string,
    @Body() body: any,
  ) {
    return this.storesService.updateStore(
      businessId,
      id,
      body,
    );
  }

  // ============================================================
  // DELETE /api/stores/:businessId/:id
  // Soft-delete store (owner only)
  // ============================================================

  @Delete(':businessId/:id')
  @UseGuards(BusinessOwnerGuard)
  deleteStore(
    @Param('businessId') businessId: string,
    @Param('id') id: string,
  ) {
    return this.storesService.deleteStore(
      businessId,
      id,
    );
  }
}
