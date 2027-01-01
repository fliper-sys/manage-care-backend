import {
  BadGatewayException,
  BadRequestException,
  ForbiddenException,
  Injectable,
  ServiceUnavailableException,
} from '@nestjs/common';
import { randomBytes } from 'node:crypto';
import { Prisma } from '@prisma/client';
import { PrismaService } from '@app/common';
import { NotificationsService } from '../../notifications/service/notifications.service';
import {
  CreatePaymentTransactionDto,
  InitializeKoraPaymentDto,
  VerifyKoraPaymentDto,
} from '../dto/create-payment.dto';

const ALLOWED_CHANNELS = new Set([
  'card',
  'bank_transfer',
  'pay_with_bank',
  'mobile_money',
]);

@Injectable()
export class PaymentService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly notifications: NotificationsService,
  ) {}

  private getSecret(): string {
    const secret = process.env.KORA_SECRET_KEY;

    if (!secret) {
      throw new ServiceUnavailableException({
        error: 'Kora payment gateway is not configured',
      });
    }

    return secret;
  }

  private resolveChannels(rawChannels?: string[]): string[] {
    const channels = Array.isArray(rawChannels)
      ? rawChannels.map((channel) => String(channel).trim()).filter(Boolean)
      : [];

    const filtered = channels.filter((channel) =>
      ALLOWED_CHANNELS.has(channel),
    );

    return filtered.length > 0 ? filtered : ['bank_transfer'];
  }

  private normalizeReference(rawReference: string, userId?: string): string {
    const cleaned = (rawReference || '').trim().replace(/[^a-zA-Z0-9_-]/g, '_');

    if (cleaned && cleaned.length <= 50) {
      return cleaned;
    }

    const lower = cleaned.toLowerCase();

    const prefix = lower.startsWith('kora_gym')
      ? 'kgym'
      : lower.startsWith('kora_sub')
        ? 'ksub'
        : 'kora';

    const uidPart =
      (userId || 'user').replace(/[^a-zA-Z0-9]/g, '').slice(0, 10) || 'user';

    const timePart = Date.now().toString(36);
    const randomPart = randomBytes(5).toString('hex').slice(0, 8);

    return `${prefix}_${uidPart}_${timePart}${randomPart}`.slice(0, 50);
  }

  private getKoraErrorMessage(payload: any, fallback: string): string {
    const data = payload && typeof payload === 'object' ? payload.data : null;

    if (data && typeof data === 'object') {
      for (const value of Object.values(data)) {
        if (value && typeof value === 'object') {
          const entry = value as Record<string, unknown>;

          if (entry.customErrorMessage) {
            return String(entry.customErrorMessage);
          }

          if (entry.message) {
            return String(entry.message);
          }
        }
      }
    }

    return String(payload?.message || fallback);
  }

  private async parseResponse(response: Response): Promise<any> {
    try {
      return await response.json();
    } catch {
      return {};
    }
  }

  async initialize(
    dto: InitializeKoraPaymentDto,
    authenticatedUserId?: string,
  ) {
    const secret = this.getSecret();

    const {
      reference: rawReference,
      amount,
      currency,
      email,
      fullName,
      redirectUrl,
      planId,
      businessId,
      userId,
      channels: rawChannels,
      recurringEnabled,
      recurrenceInterval,
    } = dto;

    const effectiveUserId = authenticatedUserId || userId;

    const reference = this.normalizeReference(rawReference, effectiveUserId);

    const channels = this.resolveChannels(rawChannels);

    const metadata: Record<string, string> = {
      planId: planId || '',
      businessId: businessId || '',
      userId: effectiveUserId || '',
      recurringEnabled: recurringEnabled === true ? 'true' : 'false',
    };

    if (recurringEnabled === true) {
      metadata.recurrenceInterval = recurrenceInterval || 'plan_duration';
    } else {
      metadata.selectedChannels = channels.join(',');
    }

    let response: Response;

    try {
      response = await fetch(
        'https://api.korapay.com/merchant/api/v1/charges/initialize',
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${secret}`,
          },
          body: JSON.stringify({
            amount: Number(amount),
            currency: (currency || 'NGN').toUpperCase(),
            reference,
            channels,
            redirect_url: redirectUrl,
            customer: {
              name: fullName,
              email,
            },
            notification_url: redirectUrl,
            metadata,
          }),
        },
      );
    } catch {
      throw new BadGatewayException({
        error: 'Failed to connect to Kora payment gateway',
      });
    }

    const payload = await this.parseResponse(response);

    if (!response.ok) {
      console.error('[kora/initialize] failed', payload);

      const message = this.getKoraErrorMessage(
        payload,
        'Failed to initialize Kora payment',
      );

      if (response.status === 400) {
        throw new BadRequestException({ error: message });
      }

      throw new BadGatewayException({ error: message });
    }

    const checkoutUrl =
      payload?.data?.checkout_url ||
      payload?.data?.checkoutUrl ||
      payload?.data?.link ||
      payload?.data?.url;

    if (!checkoutUrl) {
      console.error('[kora/initialize] missing checkout URL', payload);

      throw new BadGatewayException({
        error: 'Kora did not return a checkout URL',
      });
    }

    return {
      success: true,
      checkoutUrl,
      reference,
      redirectUrl,
    };
  }

  async createTransaction(
    dto: CreatePaymentTransactionDto,
    authenticatedUserId?: string,
  ) {
    // Only an owner of the business may record a payment against it;
    // otherwise any logged-in user could forge "completed" payments.
    if (!authenticatedUserId || !dto.businessId) {
      throw new ForbiddenException({
        error: 'A business you own is required to record a payment',
      });
    }
    const owned = await this.prisma.businesses.findFirst({
      where: { id: dto.businessId, owner_id: authenticatedUserId },
      select: { id: true },
    });
    if (!owned) {
      throw new ForbiddenException({
        error: 'Only the business owner can record a payment',
      });
    }

    const {
      transactionId,
      businessId,
      businessName,
      amount,
      currency,
      email,
      method,
      status,
      businessCategory,
      businessTier,
      processorResponse,
    } = dto;

    const created = await this.prisma.payment_transactions.create({
      data: {
        business_id: businessId || null,
        business_name: businessName || null,
        transaction_id: transactionId,
        amount,
        currency: currency || 'NGN',
        email: email || null,
        method,
        status: status || 'completed',
        business_category: businessCategory || null,
        business_tier: businessTier || null,
        processor_response: (processorResponse ?? {}) as Prisma.InputJsonValue,
      },
    });

    // Same behaviour as the old onPaymentTransactionCreate Cloud Function:
    // tell the owner about a successful payment.
    const finalStatus = (status || 'completed').toLowerCase();
    if (finalStatus === 'success' || finalStatus === 'completed') {
      await this.notifications.notifyUser(authenticatedUserId, {
        title: 'New Transfer Received',
        body: `₦${Number(amount).toFixed(2)} received (${method ?? 'payment'})`,
        type: 'payment_received',
        businessId,
        data: { transactionId, businessId },
      });
    }

    return created;
  }

  /** Public key the app needs to open the Flutterwave checkout. */
  flutterwaveConfig() {
    const publicKey = process.env.FLUTTERWAVE_PUBLIC_KEY || '';
    return { publicKey: publicKey || null };
  }

  /** Checks a Flutterwave transaction with the secret key, which stays here. */
  async verifyFlutterwave(transactionId: string) {
    const secret = process.env.FLUTTERWAVE_SECRET_KEY;
    if (!secret) {
      throw new ServiceUnavailableException({
        error: 'Flutterwave is not configured',
      });
    }
    if (!/^[A-Za-z0-9_-]{1,64}$/.test(transactionId)) {
      throw new BadRequestException('Invalid transaction id');
    }
    let response: Response;
    try {
      response = await fetch(
        `https://api.flutterwave.com/v3/transactions/${transactionId}/verify`,
        { headers: { Authorization: `Bearer ${secret}` } },
      );
    } catch {
      throw new BadGatewayException({
        error: 'Failed to verify Flutterwave payment',
      });
    }
    const payload = await this.parseResponse(response);
    const chargeStatus = String(payload?.data?.status ?? '').toLowerCase();
    const verified =
      response.ok &&
      payload?.status === 'success' &&
      ['successful', 'success'].includes(chargeStatus);
    return {
      verified,
      status: chargeStatus || null,
      amount: payload?.data?.amount ?? null,
      currency: payload?.data?.currency ?? null,
      reference: payload?.data?.tx_ref ?? null,
    };
  }

  async verify(dto: VerifyKoraPaymentDto) {
    const secret = this.getSecret();
    const { reference } = dto;

    let response: Response;

    try {
      response = await fetch(
        `https://api.korapay.com/merchant/api/v1/charges/${encodeURIComponent(reference)}`,
        {
          method: 'GET',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${secret}`,
          },
        },
      );
    } catch {
      throw new BadGatewayException({
        error: 'Failed to verify Kora payment',
      });
    }

    const payload = await this.parseResponse(response);

    if (!response.ok) {
      console.error('[kora/verify] failed', payload);

      throw new BadGatewayException({
        error: payload?.message || 'Failed to verify Kora payment',
      });
    }

    const paymentData = payload?.data || {};

    const rawStatus = (
      paymentData.status ||
      paymentData.payment_status ||
      paymentData.charge_status ||
      payload.status ||
      ''
    )
      .toString()
      .toLowerCase();

    const successStatuses = new Set([
      'success',
      'successful',
      'paid',
      'completed',
    ]);

    const isSuccessful = successStatuses.has(rawStatus);

    return {
      success: isSuccessful,
      message: isSuccessful
        ? 'Payment verified successfully'
        : payload?.message || 'Payment has not been completed successfully',
      reference,
      status: rawStatus || 'unknown',
      paymentMethod: (
        paymentData.payment_method ||
        paymentData.channel ||
        paymentData.method ||
        'kora'
      ).toString(),
      raw: payload,
    };
  }
}
