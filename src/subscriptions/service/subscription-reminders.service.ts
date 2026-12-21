import { Injectable, Logger } from '@nestjs/common';
import { Cron } from '@nestjs/schedule';
import { PrismaService } from '@app/common';
import { NotificationsService } from '../../notifications/service/notifications.service';

const DAY_MS = 24 * 60 * 60 * 1000;
const TYPE = 'subscription_trial_ending';

/**
 * Port of the notifyTrialSubscriptionExpiry Cloud Function: once a day, tell
 * owners their free trial ends in 3 days or tomorrow.
 *
 * Not ported: the recurring-renewal reminder. It relied on Firestore fields
 * (subscriptionRecurring*) that have no column in Postgres yet.
 */
@Injectable()
export class SubscriptionRemindersService {
  private readonly logger = new Logger(SubscriptionRemindersService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly notifications: NotificationsService,
  ) {}

  @Cron('0 8 * * *', { timeZone: 'Africa/Lagos' })
  async scheduledRun() {
    try {
      const n = await this.notifyTrialsEnding(new Date());
      this.logger.log(`Trial reminders sent: ${n}`);
    } catch (e) {
      this.logger.error(`Trial reminder run failed: ${(e as Error).message}`);
    }
  }

  async notifyTrialsEnding(now: Date): Promise<number> {
    const businesses = await this.prisma.businesses.findMany({
      where: {
        subscription_status: 'trial',
        is_subscription_active: true,
        owner_id: { not: null },
        subscription_end_date: {
          gt: now,
          lte: new Date(now.getTime() + 3 * DAY_MS),
        },
      },
      select: {
        id: true,
        name: true,
        owner_id: true,
        subscription_end_date: true,
      },
    });

    let sent = 0;
    for (const b of businesses) {
      if (!b.owner_id || !b.subscription_end_date) continue;
      const daysLeft = Math.ceil(
        (b.subscription_end_date.getTime() - now.getTime()) / DAY_MS,
      );
      if (daysLeft !== 3 && daysLeft !== 1) continue;

      // Do not send the same reminder twice for the same trial end date.
      const trialEnds = b.subscription_end_date.toISOString();
      const already = await this.prisma.notifications.findFirst({
        where: {
          user_id: b.owner_id,
          business_id: b.id,
          type: TYPE,
          AND: [
            { data: { path: ['daysLeft'], equals: daysLeft } },
            { data: { path: ['trialEndsAt'], equals: trialEnds } },
          ],
        },
        select: { id: true },
      });
      if (already) continue;

      const name = b.name || 'Your business';
      await this.notifications.notifyUser(b.owner_id, {
        title:
          daysLeft === 1
            ? 'Free trial ends tomorrow'
            : 'Free trial ends in 3 days',
        body: `${name}'s free trial ends in ${daysLeft} day${daysLeft === 1 ? '' : 's'}. Choose a subscription plan to keep using the app.`,
        type: TYPE,
        businessId: b.id,
        data: {
          businessId: b.id,
          businessName: name,
          daysLeft,
          trialEndsAt: trialEnds,
        },
      });
      sent++;
    }
    return sent;
  }
}
