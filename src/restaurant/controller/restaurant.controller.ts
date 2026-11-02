
import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Post,
  Put,
  HttpCode,
  HttpStatus,
  UseGuards,
} from '@nestjs/common';

import { RestaurantService } from '../service/restaurant.service';

import { BusinessMembershipGuard } from '../../auth/guards/business-membership.guard';
import { BusinessPermissionGuard } from '../../auth/guards/business-permission.guard';
import { RequireBusinessPermission } from '../../auth/decorators/require-business-permission.decorator';

@Controller('restaurant')
@UseGuards(BusinessMembershipGuard)
export class RestaurantController {
  constructor(
    private readonly restaurantService: RestaurantService,
  ) {}

  // ============================================================
  // MENU
  // ============================================================

  @Get(':businessId/menu')
  findMenu(@Param('businessId') businessId: string) {
    return this.restaurantService.findMenu(businessId);
  }

  @Post(':businessId/menu')
  createMenuItem(
    @Param('businessId') businessId: string,
    @Body() body: any,
  ) {
    return this.restaurantService.createMenuItem(businessId, body);
  }

  @Put(':businessId/menu/:id')
  updateMenuItem(
    @Param('businessId') businessId: string,
    @Param('id') id: string,
    @Body() body: any,
  ) {
    return this.restaurantService.updateMenuItem(
      businessId,
      id,
      body,
    );
  }

  @Delete(':businessId/menu/:id')
  deleteMenuItem(
    @Param('businessId') businessId: string,
    @Param('id') id: string,
  ) {
    return this.restaurantService.deleteMenuItem(businessId, id);
  }

  // ============================================================
  // TABLES
  // ============================================================

  @Get(':businessId/tables')
  findTables(@Param('businessId') businessId: string) {
    return this.restaurantService.findTables(businessId);
  }

  @Post(':businessId/tables')
  @UseGuards(BusinessMembershipGuard, BusinessPermissionGuard)
  @RequireBusinessPermission('table_management')
  createTable(
    @Param('businessId') businessId: string,
    @Body() body: any,
  ) {
    return this.restaurantService.createTable(businessId, body);
  }

  @Put(':businessId/tables/:id')
  @UseGuards(BusinessMembershipGuard, BusinessPermissionGuard)
  @RequireBusinessPermission('table_management')
  updateTable(
    @Param('businessId') businessId: string,
    @Param('id') id: string,
    @Body() body: any,
  ) {
    return this.restaurantService.updateTable(
      businessId,
      id,
      body,
    );
  }

  @Delete(':businessId/tables/:id')
  @UseGuards(BusinessMembershipGuard, BusinessPermissionGuard)
  @RequireBusinessPermission('table_management')
  deleteTable(
    @Param('businessId') businessId: string,
    @Param('id') id: string,
  ) {
    return this.restaurantService.deleteTable(businessId, id);
  }

  // ============================================================
  // ORDERS
  // ============================================================

  @Get(':businessId/orders')
  findOrders(@Param('businessId') businessId: string) {
    return this.restaurantService.findOrders(businessId);
  }

  @Post(':businessId/orders')
  createOrder(
    @Param('businessId') businessId: string,
    @Body() body: any,
  ) {
    return this.restaurantService.createOrder(businessId, body);
  }

  @Put(':businessId/orders/:id')
  updateOrder(
    @Param('businessId') businessId: string,
    @Param('id') id: string,
    @Body() body: any,
  ) {
    return this.restaurantService.updateOrder(
      businessId,
      id,
      body,
    );
  }

  // ============================================================
  // RESERVATIONS
  // ============================================================

  @Get(':businessId/reservations')
  findReservations(@Param('businessId') businessId: string) {
    return this.restaurantService.findReservations(businessId);
  }

  @Post(':businessId/reservations')
  createReservation(
    @Param('businessId') businessId: string,
    @Body() body: any,
  ) {
    return this.restaurantService.createReservation(
      businessId,
      body,
    );
  }

  @Put(':businessId/reservations/:id')
  updateReservation(
    @Param('businessId') businessId: string,
    @Param('id') id: string,
    @Body() body: any,
  ) {
    return this.restaurantService.updateReservation(
      businessId,
      id,
      body,
    );
  }

  // ============================================================
  // STAFF
  // ============================================================

  @Get(':businessId/staff')
  findStaff(@Param('businessId') businessId: string) {
    return this.restaurantService.findStaff(businessId);
  }

  @Post(':businessId/staff')
  createStaff(
    @Param('businessId') businessId: string,
    @Body() body: any,
  ) {
    return this.restaurantService.createStaff(businessId, body);
  }

  @Put(':businessId/staff/:id')
  updateStaff(
    @Param('businessId') businessId: string,
    @Param('id') id: string,
    @Body() body: any,
  ) {
    return this.restaurantService.updateStaff(
      businessId,
      id,
      body,
    );
  }

  @Delete(':businessId/staff/:id')
  deleteStaff(
    @Param('businessId') businessId: string,
    @Param('id') id: string,
  ) {
    return this.restaurantService.deleteStaff(businessId, id);
  }

  // ============================================================
  // WASTE
  // ============================================================

  @Get(':businessId/waste')
  findWaste(@Param('businessId') businessId: string) {
    return this.restaurantService.findWaste(businessId);
  }

  @Post(':businessId/waste')
  createWaste(
    @Param('businessId') businessId: string,
    @Body() body: any,
  ) {
    return this.restaurantService.createWaste(
      businessId,
      body,
    );
  }
}
