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
} from '@nestjs/common';

import { PumpsService } from '../service/pumps.service';

import { CreatePumpDto } from '../dto/create-pump.dto';
import { UpdatePumpDto } from '../dto/create-pump.dto';
import { CreatePumpUploadDto } from '../dto/create-pump.dto';
import { ReviewPumpUploadDto } from '../dto/create-pump.dto';
import { DeclinePumpUploadDto } from '../dto/create-pump.dto';
import { AdjustPumpUploadDto } from '../dto/create-pump.dto';
import { DisputePumpUploadDto } from '../dto/create-pump.dto';
import { ResolvePumpDisputeDto } from '../dto/create-pump.dto';
import { CreateBankDepositDto } from '../dto/create-pump.dto';
import { CreateAdminCashSubmissionDto } from '../dto/create-pump.dto';
import { CorrectCashSummaryDto } from '../dto/create-pump.dto';
import { PumpReviewManagerGuard } from 'src/auth/guards/pump-review-manager.guard';
import { CashTotalsAdminGuard } from 'src/auth/guards/cash-totals-admin.guard';

import { BusinessReadAccessGuard } from 'src/auth/guards/business-read-access.guard';
import { BusinessOwnerGuard } from 'src/auth/guards/business-owner.guard';

@Controller('pumps')
@UseGuards(BusinessReadAccessGuard)
export class PumpsController {
  constructor(private readonly pumpsService: PumpsService) {}

  // ---------------------------------------------------------
  // Pumps
  // ---------------------------------------------------------

  @Get(':businessId/pumps')
  getPumps(
    @Param('businessId') businessId: string,
    @Query('isActive') isActive?: string,
  ) {
    return this.pumpsService.getPumps(businessId, isActive);
  }

  @Post(':businessId/pumps')
  createPump(
    @Param('businessId') businessId: string,
    @Body() body: CreatePumpDto,
  ) {
    return this.pumpsService.createPump(businessId, body);
  }

  @Put(':businessId/pumps/:id')
  updatePump(
    @Param('businessId') businessId: string,
    @Param('id') id: string,
    @Body() body: UpdatePumpDto,
  ) {
    return this.pumpsService.updatePump(businessId, id, body);
  }

  // ---------------------------------------------------------
  // Upload listing
  // ---------------------------------------------------------

  @Get(':businessId/uploads')
  getUploads(
    @Param('businessId') businessId: string,
    @Query() query: any,
  ) {
    return this.pumpsService.getUploads(businessId, query);
  }

  @Get(':businessId/uploads/counts')
  getUploadCounts(
    @Param('businessId') businessId: string,
    @Query('workerId') workerId?: string,
  ) {
    return this.pumpsService.getUploadCounts(businessId, workerId);
  }

  @Get(':businessId/uploads/latest')
  getLatestUpload(
    @Param('businessId') businessId: string,
    @Query('pumpId') pumpId?: string,
  ) {
    return this.pumpsService.getLatestUpload(businessId, pumpId);
  }

  @Get(':businessId/uploads/:id')
  getUpload(
    @Param('businessId') businessId: string,
    @Param('id') id: string,
  ) {
    return this.pumpsService.getUpload(businessId, id);
  }

  @Post(':businessId/uploads')
  createUpload(
    @Param('businessId') businessId: string,
    @Body() body: CreatePumpUploadDto,
  ) {
    return this.pumpsService.createUpload(businessId, body);
  }

  // ---------------------------------------------------------
  // Upload review workflow
  // ---------------------------------------------------------

  @Patch(':businessId/uploads/:id/review')
  @UseGuards(PumpReviewManagerGuard)
  reviewUpload(
    @Param('businessId') businessId: string,
    @Param('id') id: string,
    @Body() body: ReviewPumpUploadDto,
  ) {
    return this.pumpsService.reviewUpload(businessId, id, body);
  }

  @Patch(':businessId/uploads/:id/decline')
  @UseGuards(PumpReviewManagerGuard)
  declineUpload(
    @Param('businessId') businessId: string,
    @Param('id') id: string,
    @Body() body: DeclinePumpUploadDto,
  ) {
    return this.pumpsService.declineUpload(businessId, id, body);
  }

  @Patch(':businessId/uploads/:id/dispute')
  disputeUpload(
    @Param('businessId') businessId: string,
    @Param('id') id: string,
    @Body() body: DisputePumpUploadDto,
  ) {
    return this.pumpsService.disputeUpload(businessId, id, body);
  }

  @Patch(':businessId/uploads/:id/adjust')
  adjustUpload(
    @Param('businessId') businessId: string,
    @Param('id') id: string,
    @Body() body: AdjustPumpUploadDto,
  ) {
    return this.pumpsService.adjustUpload(businessId, id, body);
  }

  @Patch(':businessId/uploads/:id/resolve')
  resolveDispute(
    @Param('businessId') businessId: string,
    @Param('id') id: string,
    @Body() body: ResolvePumpDisputeDto,
  ) {
    return this.pumpsService.resolveDispute(businessId, id, body);
  }

  @Delete(':businessId/uploads/:id')
  @UseGuards(BusinessOwnerGuard)
  deleteUpload(
    @Param('businessId') businessId: string,
    @Param('id') id: string,
  ) {
    return this.pumpsService.deleteUpload(businessId, id);
  }

  // ---------------------------------------------------------
  // Bank deposits
  // ---------------------------------------------------------

  @Get(':businessId/bank-deposits')
  getBankDeposits(
    @Param('businessId') businessId: string,
    @Query('limit') limit?: string,
  ) {
    return this.pumpsService.getBankDeposits(businessId, limit);
  }

  @Post(':businessId/bank-deposits')
  createBankDeposit(
    @Param('businessId') businessId: string,
    @Body() body: CreateBankDepositDto,
  ) {
    return this.pumpsService.createBankDeposit(businessId, body);
  }

  // ---------------------------------------------------------
  // Petroleum cash entries
  // ---------------------------------------------------------

  @Get(':businessId/cash-entries')
  getCashEntries(
    @Param('businessId') businessId: string,
    @Query() query: any,
  ) {
    return this.pumpsService.getCashEntries(businessId, query);
  }

  // ---------------------------------------------------------
  // Cash summary
  // ---------------------------------------------------------

  @Get(':businessId/cash-summary')
  getCashSummary(
    @Param('businessId') businessId: string,
  ) {
    return this.pumpsService.getCashSummary(businessId);
  }

  @Put(':businessId/cash-summary/correction')
  @UseGuards(CashTotalsAdminGuard)
  correctCashSummary(
    @Param('businessId') businessId: string,
    @Body() body: CorrectCashSummaryDto,
  ) {
    return this.pumpsService.correctCashSummary(businessId, body);
  }

  @Get(':businessId/cash-summary/correction-log')
  getCashCorrectionLog(
    @Param('businessId') businessId: string,
  ) {
    return this.pumpsService.getCashCorrectionLog(businessId);
  }

  // ---------------------------------------------------------
  // Admin cash submissions
  // ---------------------------------------------------------

  @Get(':businessId/admin-cash-submissions')
  getAdminCashSubmissions(
    @Param('businessId') businessId: string,
    @Query('limit') limit?: string,
  ) {
    return this.pumpsService.getAdminCashSubmissions(
      businessId,
      limit,
    );
  }

  @Post(':businessId/admin-cash-submissions')
  createAdminCashSubmission(
    @Param('businessId') businessId: string,
    @Body() body: CreateAdminCashSubmissionDto,
  ) {
    return this.pumpsService.createAdminCashSubmission(
      businessId,
      body,
    );
  }

  // ---------------------------------------------------------
  // Adjustment audit log
  // ---------------------------------------------------------

  @Get(':businessId/upload-adjustments')
  getUploadAdjustments(
    @Param('businessId') businessId: string,
    @Query('uploadId') uploadId?: string,
    @Query('limit') limit?: string,
  ) {
    return this.pumpsService.getUploadAdjustments(
      businessId,
      uploadId,
      limit,
    );
  }
}