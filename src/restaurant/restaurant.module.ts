
import { Module } from '@nestjs/common';

import { RestaurantController } from './controller/restaurant.controller';
import { RestaurantService } from './service/restaurant.service';

import { PrismaModule } from '@app/common';
import { HospitalityQuotaModule } from 'src/hospitality-quota/hospitality-quota.module';
@Module({
  imports: [
    PrismaModule,
    HospitalityQuotaModule,
  ],
  controllers: [
    RestaurantController,
  ],
  providers: [
    RestaurantService,
  ],
  exports: [
    RestaurantService,
  ],
})
export class RestaurantModule {}
