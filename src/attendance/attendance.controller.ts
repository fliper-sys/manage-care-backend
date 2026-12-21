import { Controller, Get, Query, UseGuards } from '@nestjs/common';
import { AttendanceService } from './attendance.service';
import { BusinessMembershipGuard } from '../auth/guards/business-membership.guard';

@Controller('attendance')
@UseGuards(BusinessMembershipGuard)
export class AttendanceController {
  constructor(private readonly attendanceService: AttendanceService) {}

  // GET /api/attendance?businessId=...&limit=100
  // Same contract as the old server's /api/attendance read route.
  @Get()
  list(
    @Query('businessId') businessId: string,
    @Query('limit') limit?: string,
  ) {
    return this.attendanceService.list(businessId, limit);
  }
}
