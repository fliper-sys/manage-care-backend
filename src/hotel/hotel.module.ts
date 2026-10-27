import { Module } from '@nestjs/common';
import { HotelService } from './service/hotel.service';
import { HotelController } from './controller/hotel.controller';
import { PrismaModule } from '@app/common/database-module/PrismaModule/prisma.module';
import { HospitalityQuotaModule } from 'src/hospitality-quota/hospitality-quota.module';

@Module({
    imports: [
      PrismaModule,
      HospitalityQuotaModule,
    ],
  controllers: [HotelController],
  providers: [HotelService],
})
export class HotelModule {}
