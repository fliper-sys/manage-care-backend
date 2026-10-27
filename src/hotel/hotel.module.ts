import { Module } from '@nestjs/common';
import { HotelService } from './service/hotel.service';
import { HotelController } from './controller/hotel.controller';
import { PrismaModule } from '@app/common/database-module/PrismaModule/prisma.module';
import { HospitalityQuotaService } from 'src/hospitality-quota/service/hospitality-quota.service';

@Module({
    imports: [
      PrismaModule,
      HospitalityQuotaService,
    ],
  controllers: [HotelController],
  providers: [HotelService],
})
export class HotelModule {}
