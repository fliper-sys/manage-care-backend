import {
  Body,
  Controller,
  Get,
  Param,
  Post,
  Req,
  UseGuards,
} from '@nestjs/common';
import type { Request } from 'express';
import { BusinessReadAccessGuard } from '../../auth/guards/business-read-access.guard';
import { AuthTokenPayload } from '../../auth/interfaces/auth-token-payload.interface';
import { CreateBusinessDto } from '../dto/create-business.dto';
import { BusinessesService } from '../service/businesses.service';

type AuthenticatedRequest = Request & { user: AuthTokenPayload };

@Controller('businesses')
export class BusinessesController {
  constructor(private readonly businessesService: BusinessesService) {}

  // GET /api/businesses
  @Get()
  list(@Req() req: AuthenticatedRequest) {
    return this.businessesService.listForUser(req.user.id);
  }

  // POST /api/businesses
  @Post()
  create(@Req() req: AuthenticatedRequest, @Body() dto: CreateBusinessDto) {
    return this.businessesService.create(req.user.id, dto);
  }

  // GET /api/businesses/:businessId
  @Get(':businessId')
  @UseGuards(BusinessReadAccessGuard)
  findOne(@Param('businessId') businessId: string) {
    return this.businessesService.findOne(businessId);
  }
}
