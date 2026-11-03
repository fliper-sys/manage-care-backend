import { Module } from '@nestjs/common';
import { ApartmentsService } from './service/apartments.service';
import { ApartmentsController } from './controller/apartments.controller';

@Module({
  controllers: [ApartmentsController],
  providers: [ApartmentsService],
})
export class ApartmentsModule {}
