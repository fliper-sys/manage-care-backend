import { Controller, UseGuards } from '@nestjs/common';
import { HospitalityQuotaService } from '../service/hospitality-quota.service';
import { BusinessMembershipGuard } from '../../auth/guards/business-membership.guard';

// No routes are exposed yet. The guard is in place so any route added later
// is business-scoped by default.
@Controller('hospitality-quota')
@UseGuards(BusinessMembershipGuard)
export class HospitalityQuotaController {
  constructor(
    private readonly hospitalityQuotaService: HospitalityQuotaService,
  ) {}
}
