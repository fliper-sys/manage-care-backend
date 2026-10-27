import { Module } from '@nestjs/common';
import { HospitalityQuotaService } from './service/hospitality-quota.service';
import { PrismaModule } from '@app/common/database-module/PrismaModule/prisma.module';

@Module({
  imports: [PrismaModule],
  providers: [HospitalityQuotaService],
  exports: [HospitalityQuotaService],
})
export class HospitalityQuotaModule {}