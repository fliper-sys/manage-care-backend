import { Module } from '@nestjs/common';
import { PrismaModule } from '@app/common';
import {
  NotificationsController,
  PushController,
} from './controller/notifications.controller';
import { NotificationsService } from './service/notifications.service';

@Module({
  imports: [PrismaModule],
  controllers: [PushController, NotificationsController],
  providers: [NotificationsService],
})
export class NotificationsModule {}
