/* eslint-disable @typescript-eslint/no-unsafe-assignment, @typescript-eslint/no-unsafe-member-access, @typescript-eslint/no-unsafe-call, @typescript-eslint/no-unsafe-argument */
import {
  BadRequestException,
  ForbiddenException,
  NotFoundException,
} from '@nestjs/common';
import { DocumentsService } from './documents.service';

jest.mock('@app/common', () => ({ PrismaService: class PrismaService {} }));
jest.mock('@prisma/client', () => ({ Prisma: { JsonNull: 'JSONNULL' } }));

describe('DocumentsService', () => {
  let prisma: any;
  let service: DocumentsService;
  const owner = { role: 'owner', is_owner: true };
  const staff = { role: 'staff', is_owner: false };
  const now = new Date();

  beforeEach(() => {
    prisma = {
      business_documents: {
        findMany: jest.fn().mockResolvedValue([]),
        findUnique: jest.fn(),
        create: jest.fn(),
        upsert: jest.fn(),
        update: jest.fn(),
        deleteMany: jest.fn(),
      },
      $transaction: jest.fn((fn: any) => fn(prisma)),
    };
    service = new DocumentsService(prisma);
  });

  it('rejects collections that are not on the allow-list', async () => {
    await expect(service.list('b', 'sales', {})).rejects.toThrow(
      NotFoundException,
    );
    await expect(service.list('b', '../x', {})).rejects.toThrow(
      NotFoundException,
    );
  });

  it('returns documents in the Firestore shape: fields plus id', async () => {
    prisma.business_documents.findMany.mockResolvedValue([
      {
        id: 'd1',
        data: { name: 'A', id: 'spoof' },
        created_at: now,
        updated_at: now,
      },
    ]);
    const rows = await service.list('b', 'gym_members', {});
    expect(rows[0].name).toBe('A');
    expect(rows[0].id).toBe('d1');
  });

  it('turns where into JSON path equality filters and caps the limit', async () => {
    await service.list('b', 'gym_members', {
      where: '{"status":"active"}',
      limit: '99999',
    });
    const args = prisma.business_documents.findMany.mock.calls[0][0];
    expect(args.take).toBe(2000);
    expect(args.where.AND).toEqual([
      { data: { path: ['status'], equals: 'active' } },
    ]);
  });

  it('rejects bad where input', async () => {
    await expect(
      service.list('b', 'gym_members', { where: 'nope' }),
    ).rejects.toThrow(BadRequestException);
    await expect(
      service.list('b', 'gym_members', { where: '{"a b":1}' }),
    ).rejects.toThrow(BadRequestException);
    await expect(
      service.list('b', 'gym_members', { where: '{"a":{"$gt":1}}' }),
    ).rejects.toThrow(BadRequestException);
  });

  it('keeps settings changes for the owner or a manager', async () => {
    await expect(
      service.set('b', 'settings', 'main', 'u', {}, staff),
    ).rejects.toThrow(ForbiddenException);
    prisma.business_documents.upsert.mockResolvedValue({
      id: 'main',
      data: {},
      created_at: now,
      updated_at: now,
    });
    await expect(
      service.set('b', 'settings', 'main', 'u', {}, owner),
    ).resolves.toBeDefined();
  });

  it('generates an id on create and reports duplicates as a conflict', async () => {
    prisma.business_documents.create.mockResolvedValue({
      id: 'x',
      data: {},
      created_at: now,
      updated_at: now,
    });
    await service.create('b', 'gym_plans', 'u', undefined, { n: 1 }, staff);
    expect(prisma.business_documents.create.mock.calls[0][0].data.id).toMatch(
      /[0-9a-f-]{36}/,
    );
    prisma.business_documents.create.mockRejectedValue({ code: 'P2002' });
    await expect(
      service.create('b', 'gym_plans', 'u', 'dup', {}, staff),
    ).rejects.toThrow('already exists');
  });

  it('merge keeps existing fields and overrides given ones', async () => {
    prisma.business_documents.findUnique.mockResolvedValue({
      data: { a: 1, b: 2 },
    });
    prisma.business_documents.update.mockImplementation(
      async ({ data }: any) => ({
        id: 'd',
        data: data.data,
        created_at: now,
        updated_at: now,
      }),
    );
    const r = await service.merge('b', 'gym_members', 'd', { b: 3 }, staff);
    expect(r.a).toBe(1);
    expect(r.b).toBe(3);
  });

  it('only managers delete', async () => {
    await expect(
      service.remove('b', 'gym_members', 'd', staff),
    ).rejects.toThrow(ForbiddenException);
    prisma.business_documents.deleteMany.mockResolvedValue({ count: 0 });
    await expect(
      service.remove('b', 'gym_members', 'd', owner),
    ).rejects.toThrow(NotFoundException);
    prisma.business_documents.deleteMany.mockResolvedValue({ count: 1 });
    await expect(
      service.remove('b', 'gym_members', 'd', owner),
    ).resolves.toEqual({ deleted: true });
  });
});
