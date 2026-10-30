
import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Post,
  Put,
  UseGuards,
} from '@nestjs/common';

import { DrinkService } from '../service/drink.service';
import { CreateBarTableDto } from '../dto/create-drink.dto';
import { SaveDrinkOrderDto } from '../dto/create-drink.dto';
import { UpdateDrinkOrderDto } from '../dto/create-drink.dto';
import { SaveBarInvoiceDto } from '../dto/create-drink.dto';

import { BusinessMembershipGuard } from '../../auth/guards/business-membership.guard';
import { BusinessPermissionGuard } from '../../auth/guards/business-permission.guard';
import { JwtAuthGuard } from '../../auth/guards/jwt-auth.guard';
import { RequireBusinessPermission } from '../../auth/decorators/require-business-permission.decorator';

@Controller('drinks')
@UseGuards(JwtAuthGuard, BusinessMembershipGuard)
export class DrinkController {
  constructor(
    private readonly drinksService: DrinkService,
  ) {}

  // ---------- Bar tables ----------

  @Get(':businessId/bar-tables')
  findBarTables(
    @Param('businessId') businessId: string,
  ) {
    return this.drinksService.findBarTables(businessId);
  }

  @Post(':businessId/bar-tables')
  @UseGuards(BusinessPermissionGuard)
  @RequireBusinessPermission('table_management')
  createBarTable(
    @Param('businessId') businessId: string,
    @Body() dto: CreateBarTableDto,
  ) {
    return this.drinksService.createBarTable(businessId, dto);
  }

  @Delete(':businessId/bar-tables/:label')
  @HttpCode(HttpStatus.OK)
  @UseGuards(BusinessPermissionGuard)
  @RequireBusinessPermission('table_management')
  deleteBarTable(
    @Param('businessId') businessId: string,
    @Param('label') label: string,
  ) {
    return this.drinksService.deleteBarTable(
      businessId,
      label,
    );
  }

  // ---------- Draft orders ----------

  @Get(':businessId/orders')
  findOrders(
    @Param('businessId') businessId: string,
  ) {
    return this.drinksService.findOrders(businessId);
  }

  @Post(':businessId/orders')
  @HttpCode(HttpStatus.CREATED)
  saveOrder(
    @Param('businessId') businessId: string,
    @Body() dto: SaveDrinkOrderDto,
  ) {
    return this.drinksService.saveOrder(businessId, dto);
  }

  @Put(':businessId/orders/:id')
  updateOrder(
    @Param('businessId') businessId: string,
    @Param('id') id: string,
    @Body() dto: UpdateDrinkOrderDto,
  ) {
    return this.drinksService.updateOrder(
      businessId,
      id,
      dto,
    );
  }

  // ---------- Invoices ----------

  @Get(':businessId/invoices')
  findInvoices(
    @Param('businessId') businessId: string,
  ) {
    return this.drinksService.findInvoices(businessId);
  }

  @Post(':businessId/invoices')
  @HttpCode(HttpStatus.CREATED)
  saveInvoice(
    @Param('businessId') businessId: string,
    @Body() dto: SaveBarInvoiceDto,
  ) {
    return this.drinksService.saveInvoice(businessId, dto);
  }
}
