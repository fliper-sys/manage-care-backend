import { Module } from '@nestjs/common';
import { PrismaModule } from '@app/common';
import {
  NotificationsController,
  PushController,
} from './controller/notifications.controller';
import { NotificationsService } from './service/notifications.service';
import { FcmService } from './service/fcm.service';
import { PushService } from './service/push.service';

@Module({
  imports: [PrismaModule],
  controllers: [PushController, NotificationsController],
  providers: [NotificationsService, FcmService, PushService],
  exports: [NotificationsService, PushService],
})
export class NotificationsModule {}
