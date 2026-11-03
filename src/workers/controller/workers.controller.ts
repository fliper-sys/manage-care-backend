
import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Post,
  Put,
  Query,
  UseGuards,
} from '@nestjs/common';

import { WorkersService } from '../service/workers.service';
import { BusinessMembershipGuard } from '../../auth/guards/business-membership.guard';
import { BusinessOwnerGuard } from '../../auth/guards/business-owner.guard';

@Controller('workers')
@UseGuards(BusinessMembershipGuard)
export class WorkersController {
  constructor(
    private readonly workersService: WorkersService,
  ) {}

  /**
   * GET /api/workers/:businessId
   */
  @Get(':businessId')
  findWorkers(
    @Param('businessId') businessId: string,
    @Query('page') page?: string,
    @Query('limit') limit?: string,
    @Query('search') search?: string,
    @Query('isActive') isActive?: string,
  ) {
    return this.workersService.findWorkers(
      businessId,
      {
        page: page ? Number(page) : undefined,
        limit: limit ? Number(limit) : undefined,
        search,
        isActive,
      },
    );
  }

  /**
   * GET /api/workers/:businessId/:id
   */
  @Get(':businessId/:id')
  findWorker(
    @Param('businessId') businessId: string,
    @Param('id') id: string,
  ) {
    return this.workersService.findWorker(
      businessId,
      id,
    );
  }

  /**
   * POST /api/workers/:businessId
   * Owner only.
   */
  @Post(':businessId')
  @UseGuards(BusinessOwnerGuard)
  createWorker(
    @Param('businessId') businessId: string,
    @Body() body: any,
  ) {
    return this.workersService.createWorker(
      businessId,
      body,
    );
  }

  /**
   * PUT /api/workers/:businessId/:id
   * Owner only.
   */
  @Put(':businessId/:id')
  @UseGuards(BusinessOwnerGuard)
  updateWorker(
    @Param('businessId') businessId: string,
    @Param('id') id: string,
    @Body() body: any,
  ) {
    return this.workersService.updateWorker(
      businessId,
      id,
      body,
    );
  }

  /**
   * DELETE /api/workers/:businessId/:id
   * Owner only.
   */
  @Delete(':businessId/:id')
  @UseGuards(BusinessOwnerGuard)
  deleteWorker(
    @Param('businessId') businessId: string,
    @Param('id') id: string,
  ) {
    return this.workersService.deleteWorker(
      businessId,
      id,
    );
  }
}
