import { Module } from '@nestjs/common';
import { PumpsService } from './service/pumps.service';
import { PumpsController } from './controller/pumps.controller';
import { PrismaModule } from '@app/common';

@Module({
  imports: [PrismaModule],
  controllers: [PumpsController],
  providers: [PumpsService],
  exports:[PumpsService]
})
export class PumpsModule {}
