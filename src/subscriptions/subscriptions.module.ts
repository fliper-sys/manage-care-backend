import { Module } from '@nestjs/common';

import { SubscriptionsController } from './controller/subscriptions.controller';
import { SubscriptionsService } from './service/subscriptions.service';

import { PrismaModule } from '@app/common';
import { NotificationsModule } from '../notifications/notifications.module';
import { SubscriptionRemindersService } from './service/subscription-reminders.service';

@Module({
  imports: [PrismaModule, NotificationsModule],
  controllers: [SubscriptionsController],
  providers: [SubscriptionsService, SubscriptionRemindersService],
  exports: [SubscriptionsService],
})
export class SubscriptionsModule {}
