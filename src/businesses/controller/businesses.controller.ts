import {
  Body,
  Controller,
  Get,
  Param,
  Post,
  Req,
  UseGuards,
} from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import type { Request } from 'express';
import { BusinessReadAccessGuard } from '../../auth/guards/business-read-access.guard';
import { AuthTokenPayload } from '../../auth/interfaces/auth-token-payload.interface';
import { CreateBusinessDto, LookupOwnerDto } from '../dto/create-business.dto';
import { BusinessesService } from '../service/businesses.service';

type AuthenticatedRequest = Request & { user: AuthTokenPayload };

@Controller('businesses')
export class BusinessesController {
  constructor(private readonly businessesService: BusinessesService) {}

  // POST /api/businesses/lookup-owner
  // Finds the businesses of an owner given their email or account id. Only the
  // id, name and type come back, and an unknown owner looks the same as an
  // owner with no businesses.
  @Throttle({ default: { ttl: 60_000, limit: 10 } })
  @Post('lookup-owner')
  lookupOwner(@Body() dto: LookupOwnerDto) {
    return this.businessesService.lookupByOwner(dto.owner);
  }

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

  // GET /api/businesses/restriction/current
  // Restriction state of the caller's own business, restricted or not.
  @Get('restriction/current')
  currentRestriction(@Req() req: AuthenticatedRequest) {
    return this.businessesService.restrictionForUser(req.user.id);
  }

  // GET /api/businesses/:businessId/restriction
  @Get(':businessId/restriction')
  @UseGuards(BusinessReadAccessGuard)
  restriction(@Param('businessId') businessId: string) {
    return this.businessesService.restrictionState(businessId);
  }

  // GET /api/businesses/:businessId
  @Get(':businessId')
  @UseGuards(BusinessReadAccessGuard)
  findOne(@Param('businessId') businessId: string) {
    return this.businessesService.findOne(businessId);
  }
}
