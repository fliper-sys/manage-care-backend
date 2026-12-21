/* eslint-disable @typescript-eslint/no-unsafe-assignment, @typescript-eslint/no-unsafe-member-access, @typescript-eslint/no-unsafe-call, @typescript-eslint/no-unsafe-argument */
import { SubscriptionRemindersService } from './subscription-reminders.service';

jest.mock('@app/common', () => ({ PrismaService: class PrismaService {} }));
jest.mock('@nestjs/schedule', () => ({ Cron: () => () => undefined }));
jest.mock('../../notifications/service/notifications.service', () => ({
  NotificationsService: class NotificationsService {},
}));

const DAY = 24 * 60 * 60 * 1000;

describe('SubscriptionRemindersService', () => {
  const now = new Date('2026-12-21T08:00:00Z');
  let prisma: any;
  let notifications: any;
  let service: SubscriptionRemindersService;

  const biz = (daysAhead: number) => ({
    id: 'b1',
    name: 'Shop',
    owner_id: 'o1',
    subscription_end_date: new Date(now.getTime() + daysAhead * DAY - 1000),
  });

  beforeEach(() => {
    prisma = {
      businesses: { findMany: jest.fn() },
      notifications: { findFirst: jest.fn().mockResolvedValue(null) },
    };
    notifications = { notifyUser: jest.fn().mockResolvedValue(undefined) };
    service = new SubscriptionRemindersService(prisma, notifications);
  });

  it('reminds at 3 days and at 1 day, not at 2', async () => {
    prisma.businesses.findMany.mockResolvedValue([biz(3), biz(2), biz(1)]);
    const sent = await service.notifyTrialsEnding(now);
    expect(sent).toBe(2);
    const titles = notifications.notifyUser.mock.calls.map(
      (c: any) => c[1].title,
    );
    expect(titles).toEqual([
      'Free trial ends in 3 days',
      'Free trial ends tomorrow',
    ]);
  });

  it('does not repeat a reminder already sent', async () => {
    prisma.businesses.findMany.mockResolvedValue([biz(1)]);
    prisma.notifications.findFirst.mockResolvedValue({ id: 1n });
    expect(await service.notifyTrialsEnding(now)).toBe(0);
    expect(notifications.notifyUser).not.toHaveBeenCalled();
  });
});
