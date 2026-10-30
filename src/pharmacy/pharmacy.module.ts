import { Module } from '@nestjs/common';
import { PharmacyService } from './service/pharmacy.service';
import { PharmacyController } from './controller/pharmacy.controller';
import { PrismaModule } from '@app/common/database-module/PrismaModule/prisma.module';

@Module({
  imports: [PrismaModule],
  controllers: [PharmacyController],
  providers: [PharmacyService],
  exports: [PharmacyService],
})
export class PharmacyModule {}
