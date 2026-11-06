import { Module } from '@nestjs/common';

import { SalesController } from './controller/sales.controller';
import { SalesService } from './service/sales.service';

import { PrismaModule } from '@app/common';

@Module({
  imports: [PrismaModule],
  controllers: [SalesController],
  providers: [SalesService],
  exports: [SalesService],
})
export class SalesModule {}