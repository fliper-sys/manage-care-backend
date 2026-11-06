
import {
  Body,
  Controller,
  Get,
  Post,
  Param,
  Query,
  Req,
  UseGuards,
  ParseUUIDPipe,
  HttpCode,
  HttpStatus,
} from '@nestjs/common';

import { DistributorsService } from '../service/distributors.service';
import { CreateDistributorDto } from '../dto/create-distributor.dto';
import { ListDistributorSalesDto } from '../dto/create-distributor.dto';
import { CreateDistributorSaleDto } from '../dto/create-distributor.dto';
import { BusinessMembershipGuard } from '../../auth/guards/business-membership.guard';
import { JwtAuthGuard } from '../../auth/guards/jwt-auth.guard';

interface AuthenticatedRequest {
  user?: {
    id?: string;
  };
}

@Controller('distributors')
@UseGuards(JwtAuthGuard, BusinessMembershipGuard)
export class DistributorsController {
  constructor(
    private readonly distributorsService: DistributorsService,
  ) {}

  // GET /api/distributors/:businessId
  @Get(':businessId')
  findAll(
    @Param('businessId', ParseUUIDPipe) businessId: string,
  ) {
    return this.distributorsService.findAll(businessId);
  }

  // POST /api/distributors/:businessId
  @Post(':businessId')
  create(
    @Param('businessId', ParseUUIDPipe) businessId: string,
    @Body() dto: CreateDistributorDto,
  ) {
    return this.distributorsService.create(businessId, dto);
  }

  // GET /api/distributors/:businessId/sales
  @Get(':businessId/sales')
  findSales(
    @Param('businessId', ParseUUIDPipe) businessId: string,
    @Query() query: ListDistributorSalesDto,
  ) {
    return this.distributorsService.findSales(
      businessId,
      query,
    );
  }

  // POST /api/distributors/:businessId/sales
  @Post(':businessId/sales')
  @HttpCode(HttpStatus.CREATED)
  createSale(
    @Param('businessId', ParseUUIDPipe) businessId: string,
    @Body() dto: CreateDistributorSaleDto,
    @Req() req: AuthenticatedRequest,
  ) {
    return this.distributorsService.createSale(
      businessId,
      dto,
      req.user?.id,
    );
  }
}
