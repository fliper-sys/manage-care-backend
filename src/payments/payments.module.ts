
import { Module } from '@nestjs/common';

import { PaymentController } from './controller/payments.controller';
import { PaymentService } from './service/payments.service';
import { PrismaModule } from '@app/common';

@Module({
  imports: [PrismaModule],
  controllers: [PaymentController],
  providers: [PaymentService],
  exports: [PaymentService],
})
export class PaymentModule {}
