jest.mock('@app/common', () => ({ PrismaService: class PrismaService {} }));
import { createHash } from 'crypto';
import { UnauthorizedException } from '@nestjs/common';
import { MarketersService } from './marketers.service';

const sha = (s: string) => createHash('sha256').update(s).digest('hex');

function build(queue: any[][]) {
  const prisma: any = {
    $queryRaw: jest.fn(async () => queue.shift() ?? []),
    $executeRaw: jest.fn(async () => 1),
    $transaction: jest.fn(async (fn: any) => fn(prisma)),
  };
  const jwt: any = { signAsync: jest.fn(async () => 'tok') };
  return { svc: new MarketersService(prisma, jwt), prisma, jwt };
}

const row = (over: any = {}) => ({
  id: '11111111-1111-1111-1111-111111111111',
  email: 'm@x.com',
  name: 'M',
  is_active: true,
  password_hash: sha('secret1'),
  ...over,
});

describe('MarketersService', () => {
  it('accepts a legacy SHA-256 password, upgrades it, and issues a marketer token', async () => {
    const { svc, prisma, jwt } = build([[row()], [row()], []]);
    const res = await svc.login('M@x.com', 'secret1');
    expect(res.accessToken).toBe('tok');
    expect(jwt.signAsync).toHaveBeenCalledWith(
      expect.objectContaining({ role: 'marketer', email: 'm@x.com' }),
      { expiresIn: '12h' },
    );
    // upgrade write + last_login write
    expect(prisma.$executeRaw).toHaveBeenCalledTimes(2);
  });

  it('rejects a wrong password and an unknown email the same way', async () => {
    await expect(build([[row()]]).svc.login('m@x.com', 'nope')).rejects.toBeInstanceOf(
      UnauthorizedException,
    );
    await expect(build([[]]).svc.login('who@x.com', 'x')).rejects.toBeInstanceOf(
      UnauthorizedException,
    );
  });

  it('rejects a deactivated marketer', async () => {
    const { svc } = build([[row({ is_active: false })]]);
    await expect(svc.login('m@x.com', 'secret1')).rejects.toBeInstanceOf(
      UnauthorizedException,
    );
  });

  it('does not credit twice for the same request', async () => {
    const marketer = row({ commission_rate_override: null, password_hash: null });
    const { svc, prisma } = build([
      [marketer], // marketer by email
      [{ settings: { marketerSubscriptionCommissionRate: 0.1 } }], // config
      [{ id: 'request_r1' }], // ledger duplicate
    ]);
    const res: any = await svc.creditReward(
      { userId: 'u1', planId: 'p', amount: 1000, marketerEmail: 'm@x.com', requestId: 'r1' },
      'admin',
    );
    expect(res).toEqual({ credited: true, duplicate: true });
    expect(prisma.$executeRaw).not.toHaveBeenCalled();
  });

  it('skips when no marketer is linked', async () => {
    const { svc } = build([]);
    const res: any = await svc.creditReward(
      { userId: 'u1', planId: 'p', amount: 1000 },
      'admin',
    );
    expect(res.credited).toBe(false);
  });
});
