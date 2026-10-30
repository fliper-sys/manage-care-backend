import { Module } from '@nestjs/common';
import { ProcurementService } from './service/procurement.service';
import { ProcurementController } from './controller/procurement.controller';
import { PrismaModule } from '@app/common';

@Module({
  imports:[PrismaModule],
  controllers: [ProcurementController],
  providers: [ProcurementService],
  exports:[ProcurementService]
})
export class ProcurementModule {}
