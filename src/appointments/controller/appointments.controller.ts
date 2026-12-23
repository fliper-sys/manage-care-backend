import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Put,
  Query,
  Req,
  UseGuards,
} from '@nestjs/common';
import { BusinessMembershipGuard } from '../../auth/guards/business-membership.guard';
import {
  AppointmentsService,
  assertCanManage,
  Membership,
} from '../service/appointments.service';
import {
  CreateAppointmentDto,
  CreateServiceItemDto,
  CreateStaffDto,
  ListAppointmentsDto,
  UpdateAppointmentDto,
  UpdateServiceItemDto,
  UpdateStaffDto,
} from '../dto/appointments.dto';

interface Req_ {
  user: { id: string };
  businessMembership?: Membership;
}

// Static segments (services, staff) are declared before :id routes.
@Controller('appointments')
@UseGuards(BusinessMembershipGuard)
export class AppointmentsController {
  constructor(private readonly service: AppointmentsService) {}

  @Get(':businessId/services')
  listServices(@Param('businessId', ParseUUIDPipe) b: string) {
    return this.service.listServices(b);
  }

  @Post(':businessId/services')
  createService(
    @Param('businessId', ParseUUIDPipe) b: string,
    @Body() dto: CreateServiceItemDto,
    @Req() req: Req_,
  ) {
    assertCanManage(req.businessMembership);
    return this.service.createService(b, dto);
  }

  @Put(':businessId/services/:id')
  updateService(
    @Param('businessId', ParseUUIDPipe) b: string,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateServiceItemDto,
    @Req() req: Req_,
  ) {
    assertCanManage(req.businessMembership);
    return this.service.updateService(b, id, dto);
  }

  @Delete(':businessId/services/:id')
  deleteService(
    @Param('businessId', ParseUUIDPipe) b: string,
    @Param('id', ParseUUIDPipe) id: string,
    @Req() req: Req_,
  ) {
    assertCanManage(req.businessMembership);
    return this.service.deleteService(b, id);
  }

  @Get(':businessId/staff')
  listStaff(@Param('businessId', ParseUUIDPipe) b: string) {
    return this.service.listStaff(b);
  }

  @Post(':businessId/staff')
  createStaff(
    @Param('businessId', ParseUUIDPipe) b: string,
    @Body() dto: CreateStaffDto,
    @Req() req: Req_,
  ) {
    assertCanManage(req.businessMembership);
    return this.service.createStaff(b, dto);
  }

  @Put(':businessId/staff/:id')
  updateStaff(
    @Param('businessId', ParseUUIDPipe) b: string,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateStaffDto,
    @Req() req: Req_,
  ) {
    assertCanManage(req.businessMembership);
    return this.service.updateStaff(b, id, dto);
  }

  @Delete(':businessId/staff/:id')
  deleteStaff(
    @Param('businessId', ParseUUIDPipe) b: string,
    @Param('id', ParseUUIDPipe) id: string,
    @Req() req: Req_,
  ) {
    assertCanManage(req.businessMembership);
    return this.service.deleteStaff(b, id);
  }

  @Get(':businessId')
  list(
    @Param('businessId', ParseUUIDPipe) b: string,
    @Query() q: ListAppointmentsDto,
  ) {
    return this.service.list(b, q);
  }

  @Post(':businessId')
  create(
    @Param('businessId', ParseUUIDPipe) b: string,
    @Body() dto: CreateAppointmentDto,
    @Req() req: Req_,
  ) {
    return this.service.create(b, req.user.id, dto);
  }

  @Patch(':businessId/:id')
  update(
    @Param('businessId', ParseUUIDPipe) b: string,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateAppointmentDto,
  ) {
    return this.service.update(b, id, dto);
  }

  @Delete(':businessId/:id')
  remove(
    @Param('businessId', ParseUUIDPipe) b: string,
    @Param('id', ParseUUIDPipe) id: string,
    @Req() req: Req_,
  ) {
    assertCanManage(req.businessMembership);
    return this.service.remove(b, id);
  }
}
