
import { Module } from '@nestjs/common';

import { ReturnsController } from './controller/returns.controller';
import { ReturnsService } from './service/returns.service';

import { PrismaModule } from '@app/common';

@Module({
  imports: [
    PrismaModule,
  ],
  controllers: [
    ReturnsController,
  ],
  providers: [
    ReturnsService,
  ],
  exports: [
    ReturnsService,
  ],
})
export class ReturnsModule {}
