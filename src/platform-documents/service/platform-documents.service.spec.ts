jest.mock('@app/common', () => ({ PrismaService: class PrismaService {} }));
import { ForbiddenException, NotFoundException } from '@nestjs/common';
import { PlatformDocumentsService } from './platform-documents.service';

describe('PlatformDocumentsService', () => {
  const user = { id: 'u1', email: 'owner@x.com' };
  const admin = { id: 'a1', email: 'Admin@x.com' };
  let prisma: any;
  let service: PlatformDocumentsService;

  beforeEach(() => {
    process.env.PLATFORM_ADMIN_EMAILS = 'admin@x.com';
    prisma = {
      platform_documents: {
        findMany: jest.fn().mockResolvedValue([]),
        findFirst: jest.fn(),
        findUnique: jest.fn(),
        create: jest.fn().mockImplementation(async ({ data }) => ({
          ...data,
          created_at: new Date(),
          updated_at: new Date(),
        })),
        update: jest.fn(),
        deleteMany: jest.fn(),
      },
      $transaction: jest.fn((fn) => fn(prisma)),
    };
    service = new PlatformDocumentsService(prisma);
  });

  it('rejects unknown collections', async () => {
    await expect(service.list('users', user, {})).rejects.toBeInstanceOf(
      NotFoundException,
    );
  });

  it('limits a normal user to their own rows but not an admin', async () => {
    await service.list('batch_operations', user, {});
    expect(prisma.platform_documents.findMany.mock.calls[0][0].where).toMatchObject(
      { owner_id: 'u1' },
    );
    await service.list('batch_operations', admin, {});
    expect(
      prisma.platform_documents.findMany.mock.calls[1][0].where.owner_id,
    ).toBeUndefined();
  });

  it('ignores admin-only fields on create and starts as pending', async () => {
    const res: any = await service.create(
      'product_installation_requests',
      user,
      undefined,
      { total: 5, status: 'approved', adminNotes: 'free!' },
    );
    expect(res.total).toBe(5);
    expect(res.status).toBe('pending');
    expect(res.adminNotes).toBeUndefined();
    expect(res.owner_id).toBe('u1');
  });

  it('lets an admin approve but not the owner', async () => {
    prisma.platform_documents.findUnique.mockResolvedValue({
      data: { status: 'pending' },
      owner_id: 'u1',
    });
    prisma.platform_documents.update.mockImplementation(async ({ data }) => ({
      id: 'r1', owner_id: 'u1', created_at: new Date(), updated_at: new Date(),
      data: data.data,
    }));
    const byOwner: any = await service.merge(
      'product_installation_requests', 'r1', user, { status: 'approved', paymentStatus: 'uploaded' },
    );
    expect(byOwner.status).toBe('pending');
    expect(byOwner.paymentStatus).toBe('uploaded');
    const byAdmin: any = await service.merge(
      'product_installation_requests', 'r1', admin, { status: 'approved' },
    );
    expect(byAdmin.status).toBe('approved');
  });

  it("hides someone else's row", async () => {
    prisma.platform_documents.findUnique.mockResolvedValue({
      data: {}, owner_id: 'other',
    });
    await expect(
      service.merge('batch_operations', 'x', user, { a: 1 }),
    ).rejects.toBeInstanceOf(NotFoundException);
  });

  it('only lets an admin delete', async () => {
    await expect(
      service.remove('batch_operations', 'x', user),
    ).rejects.toBeInstanceOf(ForbiddenException);
  });
});
