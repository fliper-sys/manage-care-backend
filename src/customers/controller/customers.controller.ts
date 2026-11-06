
import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
  Post,
  Put,
  Query,
  UseGuards,
  HttpCode,
  HttpStatus,
  ParseUUIDPipe,
} from '@nestjs/common';

import { CustomersService } from '../service/customers.service';
import { CreateCustomerDto } from '../dto/create-customer.dto';
import { UpdateCustomerDto } from '../dto/update-customer.dto';
import { ListCustomersDto } from '../dto/create-customer.dto';
import { RecordPurchaseDto } from '../dto/create-customer.dto';

import { BusinessMembershipGuard } from '../../auth/guards/business-membership.guard';
import { JwtAuthGuard } from '../../auth/guards/jwt-auth.guard';

@Controller('customers')
@UseGuards(JwtAuthGuard, BusinessMembershipGuard)
export class CustomersController {
  constructor(private readonly customersService: CustomersService) {}

  // GET /api/customers/:businessId
  @Get(':businessId')
  findAll(
    @Param('businessId', ParseUUIDPipe) businessId: string,
    @Query() query: ListCustomersDto,
  ) {
    return this.customersService.findAll(businessId, query);
  }

  // GET /api/customers/:businessId/top
  @Get(':businessId/top')
  findTop(
    @Param('businessId', ParseUUIDPipe) businessId: string,
    @Query('limit') limit?: string,
  ) {
    return this.customersService.findTop(businessId, limit);
  }

  // GET /api/customers/:businessId/:id
  @Get(':businessId/:id')
  findOne(
    @Param('businessId', ParseUUIDPipe) businessId: string,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.customersService.findOne(businessId, id);
  }

  // POST /api/customers/:businessId
  @Post(':businessId')
  create(
    @Param('businessId', ParseUUIDPipe) businessId: string,
    @Body() dto: CreateCustomerDto,
  ) {
    return this.customersService.create(businessId, dto);
  }

  // PUT /api/customers/:businessId/:id
  @Put(':businessId/:id')
  update(
    @Param('businessId', ParseUUIDPipe) businessId: string,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateCustomerDto,
  ) {
    return this.customersService.update(businessId, id, dto);
  }

  // PATCH /api/customers/:businessId/:id/purchase
  @Patch(':businessId/:id/purchase')
  recordPurchase(
    @Param('businessId', ParseUUIDPipe) businessId: string,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: RecordPurchaseDto,
  ) {
    return this.customersService.recordPurchase(
      businessId,
      id,
      dto,
    );
  }

  // PATCH /api/customers/:businessId/:id/metadata
  @Patch(':businessId/:id/metadata')
  mergeMetadata(
    @Param('businessId', ParseUUIDPipe) businessId: string,
    @Param('id', ParseUUIDPipe) id: string,
    @Body('metadata') metadata: Record<string, unknown>,
  ) {
    if (
      metadata === null ||
      typeof metadata !== 'object' ||
      Array.isArray(metadata)
    ) {
      throw new (require('@nestjs/common').BadRequestException)(
        'metadata must be an object',
      );
    }

    return this.customersService.mergeMetadata(
      businessId,
      id,
      metadata,
    );
  }

  // DELETE /api/customers/:businessId/:id
  @Delete(':businessId/:id')
  @HttpCode(HttpStatus.OK)
  remove(
    @Param('businessId', ParseUUIDPipe) businessId: string,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.customersService.remove(businessId, id);
  }
}
