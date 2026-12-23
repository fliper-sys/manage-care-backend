import { Module } from '@nestjs/common';

import { PaymentController } from './controller/payments.controller';
import { PaymentService } from './service/payments.service';
import { PrismaModule } from '@app/common';
import { NotificationsModule } from '../notifications/notifications.module';

@Module({
  imports: [PrismaModule, NotificationsModule],
  controllers: [PaymentController],
  providers: [PaymentService],
  exports: [PaymentService],
})
export class PaymentModule {}
