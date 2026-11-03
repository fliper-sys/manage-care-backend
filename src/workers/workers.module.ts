
import { Module } from '@nestjs/common';

import { WorkersController } from './controller/workers.controller';
import { WorkersService } from './service/workers.service';

import { PrismaModule } from '@app/common';
import { AuthModule } from '../auth/auth.module';
import { HospitalityQuotaModule } from 'src/hospitality-quota/hospitality-quota.module';

@Module({
  imports: [
    PrismaModule,
    AuthModule,
    HospitalityQuotaModule,
  ],
  controllers: [WorkersController],
  providers: [WorkersService],
  exports: [WorkersService],
})
export class WorkersModule {}
