import { Module } from '@nestjs/common';

import { PumpsController } from './controller/pumps.controller';
import { PumpsService } from './service/pumps.service';

import { PumpReviewManagerGuard } from '../auth/guards/pump-review-manager.guard';
import { CashTotalsAdminGuard } from '../auth/guards/cash-totals-admin.guard';

import { PrismaModule } from '@app/common';

@Module({
  imports: [PrismaModule],
  controllers: [PumpsController],
  providers: [
    PumpsService,
    PumpReviewManagerGuard,
    CashTotalsAdminGuard,
  ],
  exports: [PumpsService],
})
export class PumpsModule {}