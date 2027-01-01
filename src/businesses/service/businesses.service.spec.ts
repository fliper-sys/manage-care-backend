/* eslint-disable @typescript-eslint/no-unsafe-assignment, @typescript-eslint/no-unsafe-member-access, @typescript-eslint/no-unsafe-call, @typescript-eslint/no-unsafe-argument */
import { NotFoundException } from '@nestjs/common';
import { BusinessesService } from './businesses.service';

jest.mock('@app/common', () => ({ PrismaService: class PrismaService {} }));

describe('BusinessesService', () => {
  let service: BusinessesService;
  let prisma: any;
  let tx: any;

  beforeEach(() => {
    tx = {
      businesses: {
        create: jest.fn().mockResolvedValue({ id: 'biz-id', name: 'Shop' }),
      },
      business_members: { create: jest.fn() },
      profiles: { updateMany: jest.fn() },
    };
    prisma = {
      businesses: { findMany: jest.fn(), findFirst: jest.fn(), findUnique: jest.fn() },
      $queryRaw: jest.fn(),
      business_members: { createMany: jest.fn() },
      workers: { findFirst: jest.fn() },
      $transaction: jest.fn((fn: (t: unknown) => unknown) => fn(tx)),
    };
    service = new BusinessesService(prisma);
  });

  it('creates a free-plan business owned by the caller and links the owner', async () => {
    await service.create('user-id', { name: '  Shop  ' });

    const data = tx.businesses.create.mock.calls[0][0].data;
    expect(data).toMatchObject({
      name: 'Shop',
      owner_id: 'user-id',
      subscription_tier: 'free',
      subscription_plan: 'free',
      currency: 'NGN',
    });
    expect(tx.business_members.create).toHaveBeenCalledWith({
      data: {
        user_id: 'user-id',
        business_id: 'biz-id',
        role: 'owner',
        is_owner: true,
        is_active: true,
      },
    });
    expect(tx.profiles.updateMany).toHaveBeenCalledWith({
      where: { id: 'user-id', current_business_id: null },
      data: expect.objectContaining({ current_business_id: 'biz-id' }),
    });
  });

  it('ignores client-supplied id, owner and subscription fields', async () => {
    await service.create('user-id', {
      name: 'Shop',
      id: 'someone-elses-business',
      owner_id: 'attacker',
      subscription_tier: 'premium',
    } as never);

    const data = tx.businesses.create.mock.calls[0][0].data;
    expect(data.id).toBeUndefined();
    expect(data.owner_id).toBe('user-id');
    expect(data.subscription_tier).toBe('free');
  });

  it('lists only active, non-deleted businesses the user owns or belongs to', async () => {
    await service.listForUser('user-id');

    const where = prisma.businesses.findMany.mock.calls[0][0].where;
    expect(where).toMatchObject({ is_active: true, is_deleted: false });
    expect(JSON.stringify(where.OR)).toContain('user-id');
  });

  it('throws when the business does not exist', async () => {
    prisma.businesses.findFirst.mockResolvedValue(null);
    await expect(service.findOne('missing')).rejects.toBeInstanceOf(
      NotFoundException,
    );
  });

  describe('resolveSession', () => {
    it('returns the owner membership and repairs a missing membership row', async () => {
      prisma.businesses.findFirst.mockResolvedValue({
        id: 'biz-id',
        name: 'Shop',
        business_members: [],
      });

      const result = await service.resolveSession('user-id');

      expect(result.membership).toMatchObject({
        business_id: 'biz-id',
        role: 'owner',
        is_owner: true,
      });
      expect(result.business).toEqual({ id: 'biz-id', name: 'Shop' });
      expect(
        prisma.business_members.createMany.mock.calls[0][0].skipDuplicates,
      ).toBe(true);
    });

    it('does not touch memberships that already exist', async () => {
      prisma.businesses.findFirst.mockResolvedValue({
        id: 'biz-id',
        business_members: [{ permissions: { a: 1 }, store_id: 's1' }],
      });

      const result = await service.resolveSession('user-id');

      expect(result.membership).toMatchObject({
        permissions: { a: 1 },
        store_id: 's1',
      });
      expect(prisma.business_members.createMany).not.toHaveBeenCalled();
    });

    it('falls back to a worker account', async () => {
      prisma.businesses.findFirst.mockResolvedValue(null);
      prisma.workers.findFirst.mockResolvedValue({
        business_id: 'biz-id',
        role: 'cashier',
        permissions: null,
        store_id: 's1',
        is_active: null,
        businesses: { id: 'biz-id' },
      });

      const result = await service.resolveSession('worker-id');

      expect(result.membership).toEqual({
        business_id: 'biz-id',
        role: 'cashier',
        permissions: {},
        store_id: 's1',
        is_active: true,
        is_owner: false,
      });
    });

    it('throws when the user has no business at all', async () => {
      prisma.businesses.findFirst.mockResolvedValue(null);
      prisma.workers.findFirst.mockResolvedValue(null);
      await expect(service.resolveSession('nobody')).rejects.toBeInstanceOf(
        NotFoundException,
      );
    });
  });

  describe('lookupByOwner', () => {
    it('finds by email without case sensitivity and returns only safe fields', async () => {
      prisma.businesses.findMany.mockResolvedValue([{ id: 'b1', name: 'Shop', business_type: 'retail' }]);
      const out = await service.lookupByOwner(' Owner@Example.com ');
      const arg = prisma.businesses.findMany.mock.calls[0][0];
      expect(arg.where.profiles_businesses_owner_idToprofiles).toEqual({
        email: { equals: 'Owner@Example.com', mode: 'insensitive' },
      });
      expect(arg.select).toEqual({ id: true, name: true, business_type: true });
      expect(out.data).toHaveLength(1);
    });

    it('finds by account id', async () => {
      prisma.businesses.findMany.mockResolvedValue([]);
      await service.lookupByOwner('0b1c2d3e-0000-4000-8000-000000000001');
      expect(
        prisma.businesses.findMany.mock.calls[0][0].where.profiles_businesses_owner_idToprofiles,
      ).toEqual({ id: '0b1c2d3e-0000-4000-8000-000000000001' });
    });

    it('does not query for input that is neither an email nor an id', async () => {
      const out = await service.lookupByOwner('some business name');
      expect(prisma.businesses.findMany).not.toHaveBeenCalled();
      expect(out.data).toEqual([]);
    });
  });

  describe('restrictionState', () => {
    it('reports a deactivated business as restricted with the care number', async () => {
      prisma.businesses.findUnique.mockResolvedValue({
        id: 'b1', name: 'Shop', is_active: false, is_deleted: false,
        is_restricted: false, restriction_status: 'deactivated',
        restriction_reason: null, phone: '0800',
      });
      prisma.$queryRaw.mockResolvedValue([{ settings: { customerCareWhatsapp: '234' } }]);
      const out = await service.restrictionState('b1');
      expect(out.is_restricted).toBe(true);
      expect(out.restriction_reason).toContain('deactivated');
      expect(out.customer_care_whatsapp).toBe('234');
    });

    it('reports a healthy business as not restricted', async () => {
      prisma.businesses.findUnique.mockResolvedValue({
        id: 'b1', name: 'Shop', is_active: true, is_deleted: false,
        is_restricted: false, restriction_status: 'active',
        restriction_reason: null, phone: null,
      });
      prisma.$queryRaw.mockResolvedValue([]);
      const out = await service.restrictionState('b1');
      expect(out.is_restricted).toBe(false);
      expect(out.customer_care_whatsapp).toBe('');
    });

    it('404s for an unknown business', async () => {
      prisma.businesses.findUnique.mockResolvedValue(null);
      await expect(service.restrictionState('x')).rejects.toBeInstanceOf(NotFoundException);
    });
  });
});
