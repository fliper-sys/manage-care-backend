import { Module } from '@nestjs/common';

import { SubscriptionsController } from './controller/subscriptions.controller';
import { SubscriptionsService } from './service/subscriptions.service';

import { PrismaModule } from '@app/common';

@Module({
  imports: [PrismaModule],
  controllers: [SubscriptionsController],
  providers: [SubscriptionsService],
  exports: [SubscriptionsService],
})
export class SubscriptionsModule {}