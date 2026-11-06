import {
  Controller,
  Get,
  Post,
  Put,
  Delete,
  Param,
  Query,
  Body,
  Req,
  Res,
  HttpStatus,
} from '@nestjs/common';

import type { Response } from 'express';

import { SalesService } from '../service/sales.service';

import { CreateSaleDto } from '../dto/create-sale.dto';
import { UpdateSaleDto } from '../dto/create-sale.dto';
import { SalesQueryDto } from '../dto/create-sale.dto';

@Controller('sales')
export class SalesController {
  constructor(
    private readonly salesService: SalesService,
  ) {}

  // --------------------------------------------------
  // GET SALES
  // GET /sales/:businessId
  // --------------------------------------------------

  @Get(':businessId')
  async getSales(
    @Req() req: any,
    @Param('businessId') businessId: string,
    @Query() query: SalesQueryDto,
  ) {
    return this.salesService.getSales(
      req.user.id,
      businessId,
      query,
    );
  }

  // --------------------------------------------------
  // SALES SUMMARY
  // GET /sales/:businessId/summary
  // --------------------------------------------------

  @Get(':businessId/summary')
  async getSalesSummary(
    @Req() req: any,
    @Param('businessId') businessId: string,
    @Query('period') period?: string,
    @Query('startDate') startDate?: string,
    @Query('endDate') endDate?: string,
    @Query('saleType') saleType?: string,
  ) {
    return this.salesService.getSalesSummary(
      req.user.id,
      businessId,
      {
        period,
        startDate,
        endDate,
        saleType,
      },
    );
  }

  // --------------------------------------------------
  // DAILY SALES
  // GET /sales/:businessId/daily/:date
  // --------------------------------------------------

  @Get(':businessId/daily/:date')
  async getDailySales(
    @Req() req: any,
    @Param('businessId') businessId: string,
    @Param('date') date: string,
  ) {
    return this.salesService.getDailySales(
      req.user.id,
      businessId,
      date,
    );
  }

  // --------------------------------------------------
  // GET SINGLE SALE
  // GET /sales/:businessId/:id
  // --------------------------------------------------

  @Get(':businessId/:id')
  async getSale(
    @Req() req: any,
    @Param('businessId') businessId: string,
    @Param('id') id: string,
  ) {
    return this.salesService.getSale(
      req.user.id,
      businessId,
      id,
    );
  }

  // --------------------------------------------------
  // CREATE SALE
  // POST /sales/:businessId
  // --------------------------------------------------

  @Post(':businessId')
  async createSale(
    @Req() req: any,
    @Param('businessId') businessId: string,
    @Body() dto: CreateSaleDto,
    @Res({ passthrough: true }) res: Response,
  ) {
    const result = await this.salesService.createSale(
      req.user.id,
      businessId,
      dto,
    );

    res.status(
      result.alreadyExisted
        ? HttpStatus.OK
        : HttpStatus.CREATED,
    );

    return result;
  }

  // --------------------------------------------------
  // UPDATE SALE
  // PUT /sales/:businessId/:id
  // --------------------------------------------------

  @Put(':businessId/:id')
  async updateSale(
    @Req() req: any,
    @Param('businessId') businessId: string,
    @Param('id') id: string,
    @Body() dto: UpdateSaleDto,
  ) {
    return this.salesService.updateSale(
      req.user.id,
      businessId,
      id,
      dto,
    );
  }

  // --------------------------------------------------
  // DELETE SALE
  // DELETE /sales/:businessId/:id
  // --------------------------------------------------

  @Delete(':businessId/:id')
  async deleteSale(
    @Req() req: any,
    @Param('businessId') businessId: string,
    @Param('id') id: string,
    @Body() body: { reason?: string },
  ) {
    return this.salesService.deleteSale(
      req.user.id,
      businessId,
      id,
      body?.reason,
    );
  }
}