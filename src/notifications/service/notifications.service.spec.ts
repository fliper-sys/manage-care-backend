/* eslint-disable @typescript-eslint/no-unsafe-assignment, @typescript-eslint/no-unsafe-member-access, @typescript-eslint/no-unsafe-call, @typescript-eslint/no-unsafe-argument */
import { ForbiddenException, NotFoundException } from '@nestjs/common';
import { NotificationsService } from './notifications.service';

jest.mock('@app/common', () => ({ PrismaService: class PrismaService {} }));
jest.mock('@prisma/client', () => ({
  Prisma: {
    PrismaClientKnownRequestError: class extends Error {
      code: string;
      constructor(m: string, o: { code: string }) {
        super(m);
        this.code = o.code;
      }
    },
  },
}));

describe('NotificationsService', () => {
  let service: NotificationsService;
  let prisma: any;
  let push: any;

  beforeEach(() => {
    prisma = {
      device_tokens: {
        upsert: jest.fn(),
        findUnique: jest.fn(),
        delete: jest.fn(),
        count: jest.fn().mockResolvedValue(1),
        findMany: jest.fn().mockResolvedValue([{ device_id: 'd1' }]),
      },
      notifications: {
        create: jest.fn().mockResolvedValue({ id: BigInt(7), title: 't' }),
        findMany: jest.fn().mockResolvedValue([]),
        updateMany: jest.fn(),
        deleteMany: jest.fn(),
        count: jest.fn(),
        findUnique: jest.fn(),
      },
      profiles: { update: jest.fn().mockResolvedValue({}) },
      business_members: { findFirst: jest.fn() },
      businesses: { findFirst: jest.fn() },
    };
    push = { pushToUsers: jest.fn().mockResolvedValue({ sent: 1 }) };
    service = new NotificationsService(prisma, push);
  });

  it('only lets a user notify themself without a business, and returns a numeric id', async () => {
    const res = await service.send('me', {
      title: 't',
      body: 'b',
      user_id: 'someone-else',
    } as any);
    expect(prisma.notifications.create.mock.calls[0][0].data.user_id).toBe(
      'me',
    );
    expect(res.notification.id).toBe(7);
  });

  it('lists only the caller\'s devices without tokens', async () => {
    const out = await service.listDevices('u1');
    expect(prisma.device_tokens.findMany).toHaveBeenCalledWith(
      expect.objectContaining({ where: { user_id: 'u1' } }),
    );
    expect(JSON.stringify(prisma.device_tokens.findMany.mock.calls[0][0])).not.toContain('fcm_token');
    expect(out.data).toEqual([{ device_id: 'd1' }]);
  });

  it('turns push off for the caller only', async () => {
    const out = await service.setPushEnabled('u1', false);
    expect(prisma.profiles.update).toHaveBeenCalledWith({
      where: { id: 'u1' },
      data: { push_enabled: false },
    });
    expect(out).toEqual({ push_enabled: false });
  });

  it('rejects a sender who is not in the business', async () => {
    prisma.business_members.findFirst.mockResolvedValue(null);
    prisma.businesses.findFirst.mockResolvedValue(null);
    await expect(
      service.send('me', { title: 't', body: 'b', business_id: 'biz' } as any),
    ).rejects.toBeInstanceOf(ForbiddenException);
    expect(prisma.notifications.create).not.toHaveBeenCalled();
  });

  it('rejects a recipient outside the business', async () => {
    prisma.business_members.findFirst.mockImplementation(({ where }: any) =>
      Promise.resolve(where.user_id === 'me' ? { id: 'm' } : null),
    );
    prisma.businesses.findFirst.mockResolvedValue(null);
    await expect(
      service.send('me', {
        title: 't',
        body: 'b',
        business_id: 'biz',
        user_id: 'stranger',
      } as any),
    ).rejects.toBeInstanceOf(ForbiddenException);
  });

  it("refuses to read another user's notifications", async () => {
    await expect(service.unread('me', 'other')).rejects.toBeInstanceOf(
      ForbiddenException,
    );
  });

  it('refuses to unregister a device owned by someone else', async () => {
    prisma.device_tokens.findUnique.mockResolvedValue({ user_id: 'other' });
    await expect(service.unregisterDevice('me', 'd1')).rejects.toBeInstanceOf(
      ForbiddenException,
    );
  });

  it('returns 404 when marking a notification that is not yours', async () => {
    prisma.notifications.updateMany.mockResolvedValue({ count: 0 });
    await expect(service.markRead('me', 5)).rejects.toBeInstanceOf(
      NotFoundException,
    );
  });

  it('does not fail when a worker account cannot own a device row', async () => {
    const { Prisma } = jest.requireMock('@prisma/client');
    prisma.device_tokens.upsert.mockRejectedValue(
      new Prisma.PrismaClientKnownRequestError('fk', { code: 'P2003' }),
    );
    const res = await service.registerDevice('worker', { device_id: 'd' });
    expect(res).toMatchObject({ registered: false });
  });

  it('pushes the notification to the recipient and reports the count', async () => {
    const res = await service.send('me', { title: 't', body: 'b' } as any);
    expect(push.pushToUsers).toHaveBeenCalledWith(
      ['me'],
      expect.objectContaining({ title: 't', body: 'b' }),
    );
    expect(res.push_sent).toBe(1);
  });

  it('stores the FCM token when a device registers', async () => {
    prisma.device_tokens.upsert.mockResolvedValue({});
    await service.registerDevice('me', { device_id: 'd', fcm_token: 'tok' });
    const args = prisma.device_tokens.upsert.mock.calls[0][0];
    expect(args.create.fcm_token).toBe('tok');
    expect(args.update.fcm_token).toBe('tok');
  });

  it('notifyUser never throws even if storing fails', async () => {
    prisma.notifications.create.mockRejectedValue(new Error('db down'));
    await expect(
      service.notifyUser('u', { title: 't', body: 'b', type: 'x' }),
    ).resolves.toBeUndefined();
  });
});
