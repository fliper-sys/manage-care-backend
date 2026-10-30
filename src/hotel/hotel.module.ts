import { Module } from '@nestjs/common';
import { HotelService } from './service/hotel.service';
import { HotelController } from './controller/hotel.controller';
import { PrismaModule } from '@app/common/database-module/PrismaModule/prisma.module';
import { HospitalityQuotaModule } from 'src/hospitality-quota/hospitality-quota.module';
import { AuthModule } from '../auth/auth.module';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { BusinessMembershipGuard } from '../auth/guards/business-membership.guard';

@Module({
  imports: [PrismaModule, HospitalityQuotaModule, AuthModule],
  controllers: [HotelController],
  providers: [HotelService, JwtAuthGuard, BusinessMembershipGuard],
})
export class HotelModule {}
