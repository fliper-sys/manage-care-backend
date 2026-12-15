
import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';

import { ApartmentsService } from '../service/apartments.service'
import { BusinessMembershipGuard } from '../../auth/guards/business-membership.guard';
import { ApartmentBookingsQueryDto } from '../dto/create-apartment.dto';

@Controller('apartments')
@UseGuards(BusinessMembershipGuard)
export class ApartmentController {
  constructor(
    private readonly apartmentService: ApartmentsService,
  ) {}

  // GET /api/apartments/:businessId
  @Get(':businessId')
  findApartments(
    @Param('businessId') businessId: string,
  ) {
    return this.apartmentService.findApartments(businessId);
  }

  // POST /api/apartments/:businessId
  @Post(':businessId')
  createApartment(
    @Param('businessId') businessId: string,
    @Body() body: any,
  ) {
    return this.apartmentService.createApartment(
      businessId,
      body,
    );
  }

  // GET /api/apartments/:businessId/availability
  @Get(':businessId/availability')
  checkAvailability(
    @Param('businessId') businessId: string,
    @Query('unitId') unitId: string,
    @Query('checkIn') checkIn: string,
    @Query('checkOut') checkOut: string,
  ) {
    return this.apartmentService.checkAvailability(
      businessId,
      unitId,
      checkIn,
      checkOut,
    );
  }

  // GET /api/apartments/:businessId/bookings
  @Get(':businessId/bookings')
  findBookings(
    @Param('businessId') businessId: string,
    @Query() query: ApartmentBookingsQueryDto,
  ) {
    return this.apartmentService.findBookings(
      businessId,
      query,
    );
  }

  // POST /api/apartments/:businessId/bookings
  @Post(':businessId/bookings')
  createBooking(
    @Param('businessId') businessId: string,
    @Body() body: any,
  ) {
    return this.apartmentService.createBooking(
      businessId,
      body,
    );
  }

  // GET /api/apartments/:businessId/bookings/:id/payments
  @Get(':businessId/bookings/:id/payments')
  findBookingPayments(
    @Param('businessId') businessId: string,
    @Param('id') id: string,
  ) {
    return this.apartmentService.findBookingPayments(
      businessId,
      id,
    );
  }

  // POST /api/apartments/:businessId/bookings/:id/payments
  @Post(':businessId/bookings/:id/payments')
  createBookingPayment(
    @Param('businessId') businessId: string,
    @Param('id') id: string,
    @Body() body: any,
  ) {
    return this.apartmentService.createBookingPayment(
      businessId,
      id,
      body,
    );
  }

  // GET /api/apartments/:businessId/bookings/:id
  @Get(':businessId/bookings/:id')
  findBooking(
    @Param('businessId') businessId: string,
    @Param('id') id: string,
  ) {
    return this.apartmentService.findBooking(
      businessId,
      id,
    );
  }

  // PATCH /api/apartments/:businessId/bookings/:id
  @Patch(':businessId/bookings/:id')
  updateBooking(
    @Param('businessId') businessId: string,
    @Param('id') id: string,
    @Body() body: any,
  ) {
    return this.apartmentService.updateBooking(
      businessId,
      id,
      body,
    );
  }

  // GET /api/apartments/:businessId/:apartmentId/units
  @Get(':businessId/:apartmentId/units')
  findUnits(
    @Param('businessId') businessId: string,
    @Param('apartmentId') apartmentId: string,
  ) {
    return this.apartmentService.findUnits(
      businessId,
      apartmentId,
    );
  }

  // POST /api/apartments/:businessId/:apartmentId/units
  @Post(':businessId/:apartmentId/units')
  createUnit(
    @Param('businessId') businessId: string,
    @Param('apartmentId') apartmentId: string,
    @Body() body: any,
  ) {
    return this.apartmentService.createUnit(
      businessId,
      apartmentId,
      body,
    );
  }

  // PATCH /api/apartments/:businessId/:apartmentId/units/:unitId
  @Patch(':businessId/:apartmentId/units/:unitId')
  updateUnit(
    @Param('businessId') businessId: string,
    @Param('apartmentId') apartmentId: string,
    @Param('unitId') unitId: string,
    @Body() body: any,
  ) {
    return this.apartmentService.updateUnit(
      businessId,
      apartmentId,
      unitId,
      body,
    );
  }

  // DELETE /api/apartments/:businessId/:apartmentId/units/:unitId
  @Delete(':businessId/:apartmentId/units/:unitId')
  deleteUnit(
    @Param('businessId') businessId: string,
    @Param('apartmentId') apartmentId: string,
    @Param('unitId') unitId: string,
  ) {
    return this.apartmentService.deleteUnit(
      businessId,
      apartmentId,
      unitId,
    );
  }

  // PATCH /api/apartments/:businessId/:apartmentId
  @Patch(':businessId/:apartmentId')
  updateApartment(
    @Param('businessId') businessId: string,
    @Param('apartmentId') apartmentId: string,
    @Body() body: any,
  ) {
    return this.apartmentService.updateApartment(
      businessId,
      apartmentId,
      body,
    );
  }

  // DELETE /api/apartments/:businessId/:apartmentId
  @Delete(':businessId/:apartmentId')
  deleteApartment(
    @Param('businessId') businessId: string,
    @Param('apartmentId') apartmentId: string,
  ) {
    return this.apartmentService.deleteApartment(
      businessId,
      apartmentId,
    );
  }
}
