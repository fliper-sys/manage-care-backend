import {
  Injectable,
  ForbiddenException,
  NotFoundException,
  BadRequestException,
} from '@nestjs/common';

import { PrismaService } from '@app/common';

import { ActivateSubscriptionDto } from '../dto/create-subscription.dto';
import { SyncSubscriptionDto } from '../dto/create-subscription.dto';
import { SubscriptionActionDto } from '../dto/create-subscription.dto';

const GRACE_PERIOD_DAYS = 7;

type QueryClient = {
  $queryRawUnsafe<T = unknown>(
    query: string,
    ...values: any[]
  ): Promise<T>;

  $executeRawUnsafe(
    query: string,
    ...values: any[]
  ): Promise<number>;
};

@Injectable()
export class SubscriptionsService {
  constructor(private readonly prisma: PrismaService) {}

  // --------------------------------------------------
  // DATE HELPERS
  // --------------------------------------------------

  private addDays(date: Date, days: number): Date {
    return new Date(date.getTime() + days * 24 * 60 * 60 * 1000);
  }

  private isWithinAccessWindow(
    endDate: Date | string | null,
    now: Date,
  ): boolean {
    if (!endDate) return true;

    return (
      now.getTime() <=
      this.addDays(new Date(endDate), GRACE_PERIOD_DAYS).getTime()
    );
  }

  // --------------------------------------------------
  // BUSINESS ACCESS
  // --------------------------------------------------

  private async hasBusinessAccess(
    userId: string,
    businessId: string,
    ownerOnly = false,
    db: QueryClient = this.prisma,
  ): Promise<boolean> {
    const ownerCondition = ownerOnly
      ? `OR (bm.user_id IS NOT NULL AND bm.is_owner = true)`
      : `OR bm.user_id IS NOT NULL`;

    const result = await db.$queryRawUnsafe<any[]>(
      `
        SELECT 1
        FROM businesses b
        LEFT JOIN business_members bm
          ON bm.business_id = b.id
          AND bm.user_id = $2
          AND bm.is_active = true
        WHERE b.id = $1
          AND (
            b.owner_id = $2
            ${ownerCondition}
          )
        LIMIT 1
      `,
      businessId,
      userId,
    );

    return result.length > 0;
  }

  // --------------------------------------------------
  // RESOLVE BUSINESS ID
  // --------------------------------------------------

  private async resolveBusinessId(
    userId: string,
    explicitBusinessId?: string,
    db: QueryClient = this.prisma,
  ): Promise<string | null> {
    if (explicitBusinessId) return explicitBusinessId;
    if (!userId) return null;

    const result = await db.$queryRawUnsafe<any[]>(
      `
        SELECT current_business_id, subscription_business_id
        FROM profiles
        WHERE id = $1
      `,
      userId,
    );

    if (!result.length) return null;

    return (
      result[0].current_business_id ||
      result[0].subscription_business_id ||
      null
    );
  }

  // --------------------------------------------------
  // WRITE USER SUBSCRIPTION SUMMARY
  // --------------------------------------------------

  private async writeUserSubscriptionSummary(
    db: QueryClient,
    data: {
      userId: string;
      businessId?: string | null;
      planId?: string;
      planTier?: string;
      planFamily?: string;
      businessType?: string;
      startDate: Date;
      endDate: Date;
      isActive: boolean;
      status: string;
      amount?: number;
      receiptUrl?: string;
    },
  ): Promise<void> {
    const {
      userId,
      businessId,
      planId,
      planTier,
      planFamily,
      businessType,
      startDate,
      endDate,
      isActive,
      status,
      amount,
      receiptUrl,
    } = data;

    if (!userId) return;

    await db.$executeRawUnsafe(
      `
        UPDATE profiles SET
          current_business_id = COALESCE($1, current_business_id),
          subscription_business_id = $1,
          subscription_plan = $2,
          subscription_tier = $3,
          subscription_family = $4,
          subscription_business_type = $5,
          has_active_subscription = $6,
          subscription_status = $7,
          subscription_start_date = $8,
          subscription_end_date = $9,
          subscription_payment_required = NOT $6,
          subscription_receipt_url = $10,
          subscription_amount = $11,
          subscription_activated_at = NOW(),
          updated_at = NOW()
        WHERE id = $12
      `,
      businessId || null,
      planId || null,
      planTier || null,
      planFamily || null,
      businessType || null,
      isActive,
      status,
      startDate,
      endDate,
      receiptUrl || null,
      amount ?? null,
      userId,
    );
  }

  // --------------------------------------------------
  // SYNC BUSINESS SUBSCRIPTION
  // --------------------------------------------------

  private async syncBusinessSubscription(
    db: QueryClient,
    businessId: string,
    data: {
      planId?: string;
      planTier?: string;
      planFamily?: string;
      businessType?: string;
      startDate: Date;
      endDate: Date;
      amount?: number;
      receiptUrl?: string;
      status: string;
      isActive: boolean;
    },
  ): Promise<void> {
    const {
      planId,
      planTier,
      planFamily,
      businessType,
      startDate,
      endDate,
      amount,
      receiptUrl,
      status,
      isActive,
    } = data;

    await db.$executeRawUnsafe(
      `
        UPDATE businesses SET
          subscription_tier = $1,
          subscription_plan = $2,
          business_class = COALESCE($1, business_class),
          subscription_family = $3,
          subscription_business_type =
            COALESCE($4, subscription_business_type),
          subscription_start_date = $5,
          subscription_end_date = $6,
          subscription_amount = COALESCE($7, subscription_amount),
          subscription_receipt_url =
            COALESCE($8, subscription_receipt_url),
          is_subscription_active = $9,
          subscription_status = $10,
          subscription_review_status = $10,
          subscription_synced_at = NOW(),
          updated_at = NOW()
        WHERE id = $11
      `,
      planTier || null,
      planId || null,
      planFamily || null,
      businessType || null,
      startDate,
      endDate,
      amount ?? null,
      receiptUrl || null,
      isActive,
      status,
      businessId,
    );
  }

  // --------------------------------------------------
  // LOG SUBSCRIPTION EVENT
  // --------------------------------------------------

  private async logEvent(
    db: QueryClient,
    data: {
      userId?: string;
      businessId?: string | null;
      action: string;
      planId?: string;
      planTier?: string;
      planFamily?: string;
      amount?: number;
      receiptUrl?: string;
      startDate?: Date | string;
      endDate?: Date | string;
    },
  ): Promise<void> {
    const {
      userId,
      businessId,
      action,
      planId,
      planTier,
      planFamily,
      amount,
      receiptUrl,
      startDate,
      endDate,
    } = data;

    await db.$executeRawUnsafe(
      `
        INSERT INTO subscription_events (
          user_id,
          business_id,
          action,
          plan_id,
          plan_tier,
          plan_family,
          amount,
          receipt_url,
          start_date,
          end_date
        )
        VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
      `,
      userId || null,
      businessId || null,
      action,
      planId || null,
      planTier || null,
      planFamily || null,
      amount ?? null,
      receiptUrl || null,
      startDate || null,
      endDate || null,
    );
  }

  // --------------------------------------------------
  // GET BUSINESS SUBSCRIPTION
  // --------------------------------------------------

  async getBusinessSubscription(
    userId: string,
    businessId: string,
  ) {
    const permitted = await this.hasBusinessAccess(userId, businessId);

    if (!permitted) {
      throw new ForbiddenException(
        'Not permitted for this business',
      );
    }

    const result = await this.prisma.$queryRawUnsafe<any[]>(
      'SELECT * FROM businesses WHERE id = $1',
      businessId,
    );

    if (!result.length) {
      throw new NotFoundException('Business not found');
    }

    return result[0];
  }

  // --------------------------------------------------
  // GET USER SUBSCRIPTION
  // --------------------------------------------------

  async getUserSubscription(
    authenticatedUserId: string,
    requestedUserId: string,
  ) {
    if (requestedUserId !== authenticatedUserId) {
      throw new ForbiddenException(
        'Cannot read another user subscription',
      );
    }

    const result = await this.prisma.$queryRawUnsafe<any[]>(
      'SELECT * FROM profiles WHERE id = $1',
      requestedUserId,
    );

    if (!result.length) {
      throw new NotFoundException('User not found');
    }

    const profile = result[0];

    delete profile.password_hash;
    delete profile.pin;

    return profile;
  }

  // --------------------------------------------------
  // ACTIVATE / RENEW SUBSCRIPTION
  // --------------------------------------------------

  async activateSubscription(
    authenticatedUserId: string,
    dto: ActivateSubscriptionDto,
  ) {
    const {
      userId: requestedUserId,
      businessId: explicitBusinessId,
      planId,
      planTier,
      planFamily,
      businessType,
      amount,
      receiptUrl,
      durationDays,
      mode,
    } = dto;

    if (requestedUserId && requestedUserId !== authenticatedUserId) {
      throw new ForbiddenException(
        'Cannot activate another user subscription',
      );
    }

    const userId = authenticatedUserId;

    if (!planId || !durationDays) {
      throw new BadRequestException(
        'planId and durationDays are required',
      );
    }

    return this.prisma.$transaction(async (tx) => {
      const db = tx as unknown as QueryClient;

      const businessId = await this.resolveBusinessId(
        userId,
        explicitBusinessId,
        db,
      );
      if(!businessId && !userId) {
        throw new BadRequestException(
          'Either businessId or userId must be provided',
        );
      }

      if (
        businessId &&
        !(await this.hasBusinessAccess(
          userId,
          businessId,
          true,
          db,
        ))
      ) {
        throw new ForbiddenException(
          'Only the business owner can change its subscription',
        );
      }

      const now = new Date();

      let startDate = now;
      let endDate = this.addDays(now, durationDays);
      let action = 'subscription_activated';

      if (mode === 'renew') {
        let existingEnd: Date | null = null;

        if (businessId) {
          const biz = await db.$queryRawUnsafe<any[]>(
            `
              SELECT subscription_end_date
              FROM businesses
              WHERE id = $1
            `,
            businessId,
          );

          existingEnd = biz[0]?.subscription_end_date || null;
        } else {
          const profile = await db.$queryRawUnsafe<any[]>(
            `
              SELECT subscription_end_date
              FROM profiles
              WHERE id = $1
            `,
            userId,
          );

          existingEnd =
            profile[0]?.subscription_end_date || null;
        }

        if (existingEnd && new Date(existingEnd) > now) {
          startDate = new Date(existingEnd);
          endDate = this.addDays(startDate, durationDays);
          action = 'subscription_renewed';
        }
      }

      await this.writeUserSubscriptionSummary(db, {
        userId,
        businessId,
        planId,
        planTier,
        planFamily,
        businessType,
        startDate,
        endDate,
        isActive: true,
        status: 'approved',
        amount,
        receiptUrl,
      });

      if (businessId) {
        await this.syncBusinessSubscription(db, businessId, {
          planId,
          planTier,
          planFamily,
          businessType,
          startDate,
          endDate,
          amount,
          receiptUrl,
          status: 'approved',
          isActive: true,
        });
      }

      await this.logEvent(db, {
        userId,
        businessId,
        action,
        planId,
        planTier,
        planFamily,
        amount,
        receiptUrl,
        startDate,
        endDate,
      });

      return {
        success: true,
        businessId,
        startDate,
        endDate,
        action,
      };
    });
  }

  // --------------------------------------------------
  // MANUALLY SYNC BUSINESS SUBSCRIPTION
  // --------------------------------------------------

  async syncSubscriptionToBusiness(
    userId: string,
    businessId: string,
    dto: SyncSubscriptionDto,
  ) {
    if (
      !(await this.hasBusinessAccess(
        userId,
        businessId,
        true,
      ))
    ) {
      throw new ForbiddenException(
        'Only the business owner can change its subscription',
      );
    }

    const {
      planId,
      planTier,
      planFamily,
      businessType,
      startDate,
      endDate,
      amount,
      receiptUrl,
    } = dto;

    if (!planId || !startDate || !endDate) {
      throw new BadRequestException(
        'planId, startDate and endDate are required',
      );
    }

    const parsedStart = new Date(startDate);
    const parsedEnd = new Date(endDate);

    if (
      Number.isNaN(parsedStart.getTime()) ||
      Number.isNaN(parsedEnd.getTime())
    ) {
      throw new BadRequestException('Invalid subscription dates');
    }

    return this.prisma.$transaction(async (tx) => {
      const db = tx as unknown as QueryClient;

      await this.syncBusinessSubscription(db, businessId, {
        planId,
        planTier,
        planFamily,
        businessType,
        startDate: parsedStart,
        endDate: parsedEnd,
        amount,
        receiptUrl,
        status: 'approved',
        isActive: true,
      });

      await this.logEvent(db, {
        businessId,
        action: 'subscription_synced',
        planId,
        planTier,
        planFamily,
        amount,
        receiptUrl,
        startDate,
        endDate,
      });

      return { success: true };
    });
  }

  // --------------------------------------------------
  // EXPIRE SUBSCRIPTION
  // --------------------------------------------------

  async expireSubscription(
    authenticatedUserId: string,
    dto: SubscriptionActionDto,
  ) {
    const { userId: requestedUserId, businessId: explicitBusinessId } =
      dto;

    if (requestedUserId && requestedUserId !== authenticatedUserId) {
      throw new ForbiddenException(
        'Cannot expire another user subscription',
      );
    }

    const userId = authenticatedUserId;

    return this.prisma.$transaction(async (tx) => {
      const db = tx as unknown as QueryClient;

      const businessId = await this.resolveBusinessId(
        userId,
        explicitBusinessId,
        db,
      );

      if (
        businessId &&
        !(await this.hasBusinessAccess(
          userId,
          businessId,
          true,
          db,
        ))
      ) {
        throw new ForbiddenException(
          'Only the business owner can change its subscription',
        );
      }

      await db.$executeRawUnsafe(
        `
          UPDATE profiles SET
            has_active_subscription = false,
            subscription_payment_required = true,
            subscription_status = 'expired',
            updated_at = NOW()
          WHERE id = $1
        `,
        userId,
      );

      if (businessId) {
        await db.$executeRawUnsafe(
          `
            UPDATE businesses SET
              is_subscription_active = false,
              subscription_status = 'expired',
              subscription_review_status = 'expired',
              updated_at = NOW()
            WHERE id = $1
          `,
          businessId,
        );
      }

      await this.logEvent(db, {
        userId,
        businessId,
        action: 'subscription_expired',
      });

      return { success: true };
    });
  }

  // --------------------------------------------------
  // CANCEL SUBSCRIPTION
  // --------------------------------------------------

  async cancelSubscription(
    authenticatedUserId: string,
    dto: SubscriptionActionDto,
  ) {
    const { userId: requestedUserId, businessId: explicitBusinessId } =
      dto;

    if (requestedUserId && requestedUserId !== authenticatedUserId) {
      throw new ForbiddenException(
        'Cannot cancel another user subscription',
      );
    }

    const userId = authenticatedUserId;

    return this.prisma.$transaction(async (tx) => {
      const db = tx as unknown as QueryClient;

      const businessId = await this.resolveBusinessId(
        userId,
        explicitBusinessId,
        db,
      );

      if (
        businessId &&
        !(await this.hasBusinessAccess(
          userId,
          businessId,
          true,
          db,
        ))
      ) {
        throw new ForbiddenException(
          'Only the business owner can change its subscription',
        );
      }

      await db.$executeRawUnsafe(
        `
          UPDATE profiles SET
            has_active_subscription = false,
            subscription_payment_required = false,
            subscription_status = 'cancelled',
            updated_at = NOW()
          WHERE id = $1
        `,
        userId,
      );

      if (businessId) {
        await db.$executeRawUnsafe(
          `
            UPDATE businesses SET
              is_subscription_active = false,
              subscription_status = 'cancelled',
              subscription_review_status = 'cancelled',
              updated_at = NOW()
            WHERE id = $1
          `,
          businessId,
        );
      }

      await this.logEvent(db, {
        userId,
        businessId,
        action: 'subscription_cancelled',
      });

      return { success: true };
    });
  }

  // --------------------------------------------------
  // VALIDATE SUBSCRIPTION
  // --------------------------------------------------

  async validateSubscription(
    authenticatedUserId: string,
    dto: SubscriptionActionDto,
  ) {
    const { userId: requestedUserId, businessId: explicitBusinessId } =
      dto;

    if (requestedUserId && requestedUserId !== authenticatedUserId) {
      throw new ForbiddenException(
        'Cannot validate another user subscription',
      );
    }

    const userId = authenticatedUserId;

    return this.prisma.$transaction(async (tx) => {
      const db = tx as unknown as QueryClient;

      const businessId = await this.resolveBusinessId(
        userId,
        explicitBusinessId,
        db,
      );

      const now = new Date();

      // BUSINESS SUBSCRIPTION VALIDATION

      if (businessId) {
        const permitted = await this.hasBusinessAccess(
          userId,
          businessId,
          false,
          db,
        );

        if (!permitted) {
          throw new ForbiddenException(
            'Not permitted for this business',
          );
        }

        const bizResult = await db.$queryRawUnsafe<any[]>(
          'SELECT * FROM businesses WHERE id = $1',
          businessId,
        );

        if (!bizResult.length) {
          return { valid: false };
        }

        const biz = bizResult[0];

        const isActive = biz.is_subscription_active === true;
        const status = (biz.subscription_status || '').toLowerCase();
        const isTrial = status === 'trial';

        const endDate = biz.subscription_end_date
          ? new Date(biz.subscription_end_date)
          : null;

        const isValid =
          isActive &&
          (!endDate ||
            (isTrial
              ? now <= endDate
              : this.isWithinAccessWindow(endDate, now)));

        if (isActive && endDate && !isValid) {
          await db.$executeRawUnsafe(
            `
              UPDATE businesses SET
                is_subscription_active = false,
                subscription_status = 'expired',
                subscription_review_status = 'expired',
                updated_at = NOW()
              WHERE id = $1
            `,
            businessId,
          );
        }

        await db.$executeRawUnsafe(
          `
            UPDATE profiles SET
              current_business_id =
                COALESCE(current_business_id, $1),
              subscription_business_id = $1,
              subscription_business_type =
                COALESCE($2, subscription_business_type),
              subscription_plan = $3,
              subscription_tier = $4,
              subscription_family =
                COALESCE($5, subscription_family),
              subscription_start_date = $6,
              subscription_end_date = $7,
              has_active_subscription = $8,
              subscription_status = $9,
              subscription_payment_required = NOT $8,
              updated_at = NOW()
            WHERE id = $10
          `,
          businessId,
          biz.business_type,
          biz.subscription_plan,
          biz.subscription_tier,
          biz.subscription_family,
          biz.subscription_start_date,
          biz.subscription_end_date,
          isValid,
          isValid ? (isTrial ? 'trial' : 'approved') : 'expired',
          userId,
        );

        return { valid: isValid };
      }

      // PROFILE SUBSCRIPTION FALLBACK

      if (!userId) {
        return { valid: false };
      }

      const profileResult = await db.$queryRawUnsafe<any[]>(
        'SELECT * FROM profiles WHERE id = $1',
        userId,
      );

      if (!profileResult.length) {
        return { valid: false };
      }

      const profile = profileResult[0];

      const hasActive =
        profile.has_active_subscription === true;

      const endDate = profile.subscription_end_date
        ? new Date(profile.subscription_end_date)
        : null;

      let valid = hasActive;

      if (
        hasActive &&
        endDate &&
        !this.isWithinAccessWindow(endDate, now)
      ) {
        await db.$executeRawUnsafe(
          `
            UPDATE profiles SET
              has_active_subscription = false,
              subscription_payment_required = true,
              subscription_status = 'expired',
              updated_at = NOW()
            WHERE id = $1
          `,
          userId,
        );

        await this.logEvent(db, {
          userId,
          action: 'subscription_expired',
        });

        valid = false;
      }

      return { valid };
    });
  }

  // --------------------------------------------------
  // SUBSCRIPTION HISTORY
  // --------------------------------------------------

  async getSubscriptionHistory(
    authenticatedUserId: string,
    businessId?: string,
    userId?: string,
  ) {
    if (!businessId && !userId) {
      throw new BadRequestException(
        'businessId or userId is required',
      );
    }

    if (userId && userId !== authenticatedUserId) {
      throw new ForbiddenException(
        'Cannot read another user subscription history',
      );
    }

    if (
      businessId &&
      !(await this.hasBusinessAccess(
        authenticatedUserId,
        businessId,
      ))
    ) {
      throw new ForbiddenException(
        'Not permitted for this business',
      );
    }

    const reqConditions: string[] = [];
    const reqParams: any[] = [];

    const evtConditions: string[] = [];
    const evtParams: any[] = [];

    if (businessId) {
      reqParams.push(businessId);
      reqConditions.push(`business_id = $${reqParams.length}`);

      evtParams.push(businessId);
      evtConditions.push(`business_id = $${evtParams.length}`);
    }

    if (userId) {
      reqParams.push(userId);
      reqConditions.push(`user_id = $${reqParams.length}`);

      evtParams.push(userId);
      evtConditions.push(`user_id = $${evtParams.length}`);
    }

    const [requests, events] = await Promise.all([
      this.prisma.$queryRawUnsafe<any[]>(
        `
          SELECT
            id,
            business_id,
            user_id,
            plan_id,
            plan_name,
            amount,
            NULL AS receipt_url,
            status,
            created_at AS "createdAt"
          FROM subscription_requests
          WHERE ${reqConditions.join(' AND ')}
          ORDER BY created_at DESC
          LIMIT 50
        `,
        ...reqParams,
      ),

      this.prisma.$queryRawUnsafe<any[]>(
        `
          SELECT
            id,
            business_id,
            user_id,
            plan_id,
            plan_tier,
            amount,
            receipt_url,
            action AS status,
            created_at AS "createdAt"
          FROM subscription_events
          WHERE ${evtConditions.join(' AND ')}
          ORDER BY created_at DESC
          LIMIT 50
        `,
        ...evtParams,
      ),
    ]);

    const combined = [...requests, ...events].sort(
      (a, b) =>
        new Date(b.createdAt).getTime() -
        new Date(a.createdAt).getTime(),
    );

    return {
      data: combined.slice(0, 50),
    };
  }

  // --------------------------------------------------
  // SUBSCRIPTION EVENTS
  // --------------------------------------------------

  async getSubscriptionEvents(
    authenticatedUserId: string,
    userId?: string,
    businessId?: string,
  ) {
    if (!userId && !businessId) {
      throw new BadRequestException(
        'businessId or userId is required',
      );
    }

    if (userId && userId !== authenticatedUserId) {
      throw new ForbiddenException(
        'Cannot read another user subscription events',
      );
    }

    if (
      businessId &&
      !(await this.hasBusinessAccess(
        authenticatedUserId,
        businessId,
      ))
    ) {
      throw new ForbiddenException(
        'Not permitted for this business',
      );
    }

    const conditions: string[] = [];
    const params: any[] = [];

    if (userId) {
      params.push(userId);
      conditions.push(`user_id = $${params.length}`);
    }

    if (businessId) {
      params.push(businessId);
      conditions.push(`business_id = $${params.length}`);
    }

    const result = await this.prisma.$queryRawUnsafe<any[]>(
      `
        SELECT *
        FROM subscription_events
        ${
          conditions.length
            ? `WHERE ${conditions.join(' AND ')}`
            : ''
        }
        ORDER BY created_at DESC
        LIMIT 200
      `,
      ...params,
    );

    return {
      data: result,
    };
  }
}