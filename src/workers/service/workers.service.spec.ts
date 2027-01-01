jest.mock('@app/common', () => ({ PrismaService: class PrismaService {} }));
jest.mock(
  'src/hospitality-quota/service/hospitality-quota.service',
  () => ({ HospitalityQuotaService: class HospitalityQuotaService {} }),
  { virtual: true },
);
import { ConflictException } from '@nestjs/common';
import { WorkersService } from './workers.service';

function build(over: any = {}) {
  const tx: any = {
    workers: {
      create: jest.fn(async ({ data }: any) => ({ id: 'w1', ...data })),
      deleteMany: jest.fn(async () => ({ count: 1 })),
    },
    profiles: { create: jest.fn(), updateMany: jest.fn() },
    business_members: {
      create: jest.fn(),
      updateMany: jest.fn(),
      count: jest.fn(async () => 0),
    },
    businesses: { count: jest.fn(async () => 0) },
  };
  const prisma: any = {
    profiles: { findFirst: jest.fn(async () => null) },
    workers: { findFirst: jest.fn(async () => null) },
    $transaction: jest.fn(async (fn: any) => fn(tx)),
    ...over,
  };
  const svc: any = new WorkersService(prisma, {} as any);
  svc.checkWorkerQuota = jest.fn();
  return { svc: svc as WorkersService, prisma, tx };
}

describe('WorkersService', () => {
  const body = {
    email: 'Staff@X.com',
    password: 'secret1',
    full_name: 'Staff',
    role: 'cashier',
    permissions: { sales: true },
  };

  it('creates the worker, a login profile and a membership with one id', async () => {
    const { svc, tx } = build();
    const res: any = await svc.createWorker('b1', body);
    expect(res.id).toBe('w1');
    expect(res.password_hash).toBeUndefined();
    expect(tx.profiles.create.mock.calls[0][0].data).toMatchObject({
      id: 'w1',
      email: 'staff@x.com',
      current_business_id: 'b1',
    });
    expect(tx.business_members.create.mock.calls[0][0].data).toMatchObject({
      user_id: 'w1',
      business_id: 'b1',
      role: 'cashier',
      is_owner: false,
    });
  });

  it('refuses an email that already has an account', async () => {
    const { svc, tx } = build({
      profiles: { findFirst: jest.fn(async () => ({ id: 'p' })) },
    });
    await expect(svc.createWorker('b1', body)).rejects.toBeInstanceOf(
      ConflictException,
    );
    expect(tx.workers.create).not.toHaveBeenCalled();
  });

  it('retires the login when the last access is removed', async () => {
    const { svc, tx } = build();
    await svc.deleteWorker('b1', 'w1');
    expect(tx.profiles.updateMany).toHaveBeenCalledWith(
      expect.objectContaining({ where: { id: 'w1' } }),
    );
  });

  it('keeps the login when the person still works elsewhere', async () => {
    const { svc, tx } = build();
    tx.business_members.count.mockResolvedValue(1);
    await svc.deleteWorker('b1', 'w1');
    expect(tx.profiles.updateMany).not.toHaveBeenCalled();
  });
});
