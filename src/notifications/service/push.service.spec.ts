/* eslint-disable @typescript-eslint/no-unsafe-assignment, @typescript-eslint/no-unsafe-member-access, @typescript-eslint/no-unsafe-call, @typescript-eslint/no-unsafe-argument */
import { PushService } from './push.service';

jest.mock('@app/common', () => ({ PrismaService: class PrismaService {} }));

describe('PushService', () => {
  let prisma: any;
  let fcm: any;
  let service: PushService;

  beforeEach(() => {
    prisma = {
      device_tokens: {
        findMany: jest
          .fn()
          .mockResolvedValue([{ fcm_token: 'a' }, { fcm_token: 'b' }]),
        updateMany: jest.fn(),
      },
    };
    fcm = {
      enabled: true,
      send: jest
        .fn()
        .mockResolvedValue({ sent: 1, failed: 1, invalidTokens: ['b'] }),
    };
    service = new PushService(prisma, fcm);
  });

  it('only targets users who have not turned push off', async () => {
    await service.pushToUsers(['u1'], { title: 't', body: 'b' });
    expect(prisma.device_tokens.findMany.mock.calls[0][0].where).toEqual({
      user_id: { in: ['u1'] },
      fcm_token: { not: null },
      profiles: { push_enabled: { not: false } },
    });
    expect(fcm.send).toHaveBeenCalledWith(['a', 'b'], {
      title: 't',
      body: 'b',
    });
  });

  it('forgets tokens that FCM reports as invalid', async () => {
    await service.pushToUsers(['u1'], { title: 't', body: 'b' });
    expect(prisma.device_tokens.updateMany).toHaveBeenCalledWith({
      where: { fcm_token: { in: ['b'] } },
      data: { fcm_token: null },
    });
  });

  it('does nothing when FCM is not configured', async () => {
    fcm.enabled = false;
    const r = await service.pushToUsers(['u1'], { title: 't', body: 'b' });
    expect(r.sent).toBe(0);
    expect(prisma.device_tokens.findMany).not.toHaveBeenCalled();
  });

  it('never throws', async () => {
    prisma.device_tokens.findMany.mockRejectedValue(new Error('x'));
    await expect(
      service.pushToUsers(['u1'], { title: 't', body: 'b' }),
    ).resolves.toEqual({ sent: 0, failed: 0, invalidTokens: [] });
  });
});
