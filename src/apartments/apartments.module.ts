
import { Module } from '@nestjs/common';

import { ApartmentController } from './controller/apartments.controller';
import { ApartmentsService } from './service/apartments.service';

import { PrismaModule } from '@app/common';
import { AuthModule } from '../auth/auth.module';

@Module({
  imports: [
    PrismaModule,
    AuthModule,
  ],
  controllers: [ApartmentController],
  providers: [ApartmentsService],
  exports: [ApartmentsService],
})
export class ApartmentsModule {}
