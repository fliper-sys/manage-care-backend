
import { PrismaModule } from '@app/common';
import { Module } from '@nestjs/common';
import { HospitalityQuotaModule } from 'src/hospitality-quota/hospitality-quota.module';
import { StoresController } from './controller/stores.controller';
import { StoresService } from './service/stores.service';



@Module({
  imports: [
    PrismaModule,
    HospitalityQuotaModule,
  ],
  controllers: [
    StoresController,
  ],
  providers: [
    StoresService,
  ],
  exports: [
    StoresService,
  ],
})
export class StoresModule {}
