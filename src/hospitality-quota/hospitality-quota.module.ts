
import { Module } from '@nestjs/common';

import { PrismaModule } from '@app/common/database-module/PrismaModule/prisma.module';
import { HospitalityQuotaService } from './service/hospitality-quota.service';

@Module({
  imports: [PrismaModule],
  providers: [HospitalityQuotaService],
  exports: [HospitalityQuotaService],
})
export class HospitalityQuotaModule {}
