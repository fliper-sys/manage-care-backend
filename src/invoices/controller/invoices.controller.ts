
import {
  Body,
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Post,
  UseGuards,
} from '@nestjs/common';

import { InvoicesService } from '../service/invoices.service';
import { CreateInvoiceDto } from '../dto/create-invoice.dto';
import { BusinessMembershipGuard } from '../../auth/guards/business-membership.guard';

@Controller('invoices')
@UseGuards(BusinessMembershipGuard)
export class InvoicesController {
  constructor(
    private readonly invoicesService: InvoicesService,
  ) {}

  @Get(':businessId')
  async findByBusiness(
    @Param('businessId', ParseUUIDPipe) businessId: string,
  ) {
    return this.invoicesService.findByBusiness(businessId);
  }

  @Post(':businessId')
  async create(
    @Param('businessId', ParseUUIDPipe) businessId: string,
    @Body() dto: CreateInvoiceDto,
  ) {
    return this.invoicesService.create(businessId, dto);
  }
}
