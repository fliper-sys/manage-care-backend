
import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
  Post,
  Put,
  Query,
  UseGuards,
} from '@nestjs/common';

import { BusinessMembershipGuard } from '../../auth/guards/business-membership.guard';
import { InventoryService } from '../service/inventory.service';
import {
  InventoryHistoryQueryDto,
  InventoryQueryDto,
  BakeryResuppliesQueryDto,
  UpdateInventoryQuantityDto,
} from '../dto/create-inventory.dto';

@Controller('inventory')
@UseGuards(BusinessMembershipGuard)
export class InventoryController {
  constructor(
    private readonly inventoryService: InventoryService,
  ) {}

  // GET /api/inventory/:businessId
  @Get(':businessId')
  findAll(
    @Param('businessId') businessId: string,
    @Query() query: InventoryQueryDto,
  ) {
    return this.inventoryService.findAll(businessId, query);
  }

  // GET /api/inventory/:businessId/fuel-stock-history
  @Get(':businessId/fuel-stock-history')
  getFuelStockHistory(
    @Param('businessId') businessId: string,
    @Query('limit') limit?: number,
  ) {
    return this.inventoryService.getFuelStockHistory(
      businessId,
      limit,
    );
  }

  // GET /api/inventory/:businessId/bakery-resupplies
  @Get(':businessId/bakery-resupplies')
  getBakeryResupplies(
    @Param('businessId') businessId: string,
    @Query() query: BakeryResuppliesQueryDto,
  ) {
    return this.inventoryService.getBakeryResupplies(
      businessId,
      query,
    );
  }

  // PATCH /api/inventory/:businessId/assign-store
  @Patch(':businessId/assign-store')
  assignStore(
    @Param('businessId') businessId: string,
    @Body() body: any,
  ) {
    return this.inventoryService.assignStore(
      businessId,
      body.store_id,
    );
  }

  // GET /api/inventory/:businessId/:id/history
  @Get(':businessId/:id/history')
  getHistory(
    @Param('businessId') businessId: string,
    @Param('id') id: string,
    @Query() query: InventoryHistoryQueryDto,
  ) {
    return this.inventoryService.getHistory(
      businessId,
      id,
      query,
    );
  }

  // POST /api/inventory/:businessId/:id/history
  @Post(':businessId/:id/history')
  addHistory(
    @Param('businessId') businessId: string,
    @Param('id') id: string,
    @Body() body: any,
  ) {
    return this.inventoryService.addHistory(
      businessId,
      id,
      body,
    );
  }

  // POST /api/inventory/:businessId/:id/resupply
  @Post(':businessId/:id/resupply')
  resupply(
    @Param('businessId') businessId: string,
    @Param('id') id: string,
    @Body() body: any,
  ) {
    return this.inventoryService.resupply(
      businessId,
      id,
      body,
    );
  }

  // PATCH /api/inventory/:businessId/:id/quantity
  @Patch(':businessId/:id/quantity')
  updateQuantity(
    @Param('businessId') businessId: string,
    @Param('id') id: string,
    @Body() body: UpdateInventoryQuantityDto,
  ) {
    return this.inventoryService.updateQuantity(
      businessId,
      id,
      body,
    );
  }

  // GET /api/inventory/:businessId/:id
  @Get(':businessId/:id')
  findOne(
    @Param('businessId') businessId: string,
    @Param('id') id: string,
  ) {
    return this.inventoryService.findOne(businessId, id);
  }

  // POST /api/inventory/:businessId
  @Post(':businessId')
  create(
    @Param('businessId') businessId: string,
    @Body() body: any,
  ) {
    return this.inventoryService.create(businessId, body);
  }

  // PUT /api/inventory/:businessId/:id
  @Put(':businessId/:id')
  update(
    @Param('businessId') businessId: string,
    @Param('id') id: string,
    @Body() body: any,
  ) {
    return this.inventoryService.update(
      businessId,
      id,
      body,
    );
  }

  // DELETE /api/inventory/:businessId/:id
  @Delete(':businessId/:id')
  remove(
    @Param('businessId') businessId: string,
    @Param('id') id: string,
  ) {
    return this.inventoryService.remove(businessId, id);
  }
}
