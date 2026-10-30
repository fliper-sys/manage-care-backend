
import {
  Body,
  Controller,
  Get,
  Param,
  Post,
  Put,
  UseGuards,
} from '@nestjs/common';

import { HotelService } from '../service/hotel.service';
import { BusinessMembershipGuard } from '../../auth/guards/business-membership.guard';
import { JwtAuthGuard } from '../../auth/guards/jwt-auth.guard';

@Controller('hotel')
@UseGuards(JwtAuthGuard, BusinessMembershipGuard)
export class HotelController {
  constructor(
    private readonly hotelService: HotelService,
  ) {}

  // Rooms
  @Get(':businessId/rooms')
  getRooms(@Param('businessId') businessId: string) {
    return this.hotelService.getRooms(businessId);
  }

  @Post(':businessId/rooms')
  saveRoom(
    @Param('businessId') businessId: string,
    @Body() body: Record<string, any>,
  ) {
    return this.hotelService.saveRoom(businessId, body);
  }

  @Put(':businessId/rooms/:id')
  updateRoom(
    @Param('businessId') businessId: string,
    @Param('id') id: string,
    @Body() body: Record<string, any>,
  ) {
    return this.hotelService.updateRoom(businessId, id, body);
  }

  // Reservations
  @Get(':businessId/reservations')
  getReservations(
    @Param('businessId') businessId: string,
  ) {
    return this.hotelService.getReservations(businessId);
  }

  @Post(':businessId/reservations')
  createReservation(
    @Param('businessId') businessId: string,
    @Body() body: Record<string, any>,
  ) {
    return this.hotelService.createReservation(
      businessId,
      body,
    );
  }

  @Put(':businessId/reservations/:id')
  updateReservation(
    @Param('businessId') businessId: string,
    @Param('id') id: string,
    @Body() body: Record<string, any>,
  ) {
    return this.hotelService.updateReservation(
      businessId,
      id,
      body,
    );
  }

  // Service orders
  @Get(':businessId/service-orders')
  getServiceOrders(
    @Param('businessId') businessId: string,
  ) {
    return this.hotelService.getServiceOrders(businessId);
  }

  @Post(':businessId/service-orders')
  saveServiceOrder(
    @Param('businessId') businessId: string,
    @Body() body: Record<string, any>,
  ) {
    return this.hotelService.saveServiceOrder(
      businessId,
      body,
    );
  }

  @Put(':businessId/service-orders/:id')
  updateServiceOrder(
    @Param('businessId') businessId: string,
    @Param('id') id: string,
    @Body() body: Record<string, any>,
  ) {
    return this.hotelService.updateServiceOrder(
      businessId,
      id,
      body,
    );
  }

  // Folio charges
  @Get(':businessId/folio-charges')
  getFolioCharges(
    @Param('businessId') businessId: string,
  ) {
    return this.hotelService.getFolioCharges(businessId);
  }

  @Post(':businessId/folio-charges')
  createFolioCharge(
    @Param('businessId') businessId: string,
    @Body() body: Record<string, any>,
  ) {
    return this.hotelService.createFolioCharge(
      businessId,
      body,
    );
  }

  // Guest profile synchronization
  @Post(':businessId/guests')
  upsertGuest(
    @Param('businessId') businessId: string,
    @Body() body: Record<string, any>,
  ) {
    return this.hotelService.upsertGuest(businessId, body);
  }
}
