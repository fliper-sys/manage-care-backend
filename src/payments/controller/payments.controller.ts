
import {
  Body,
  Controller,
  HttpCode,
  HttpStatus,
  Post,
  Req,
} from '@nestjs/common';
import { Request } from 'express';

import { PaymentService } from '../service/payments.service';
import {
  CreatePaymentTransactionDto,
  InitializeKoraPaymentDto,
  VerifyKoraPaymentDto,
} from '../dto/create-payment.dto';

interface AuthenticatedRequest extends Request {
  user?: {
    id?: string;
  };
}

@Controller('payments')
export class PaymentController {
  constructor(
    private readonly paymentService: PaymentService,
  ) {}

  @Post('kora/initialize')
  @HttpCode(HttpStatus.OK)
  async initialize(
    @Body() dto: InitializeKoraPaymentDto,
    @Req() req: AuthenticatedRequest,
  ) {
    return this.paymentService.initialize(dto, req.user?.id);
  }

  @Post('transactions')
  async createTransaction(
    @Body() dto: CreatePaymentTransactionDto,
    @Req() req: AuthenticatedRequest,
  ) {
    return this.paymentService.createTransaction(dto, req.user?.id);
  }

  @Post('kora/verify')
  @HttpCode(HttpStatus.OK)
  async verify(
    @Body() dto: VerifyKoraPaymentDto,
  ) {
    return this.paymentService.verify(dto);
  }
}
