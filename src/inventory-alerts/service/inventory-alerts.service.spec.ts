/* eslint-disable @typescript-eslint/no-unsafe-assignment, @typescript-eslint/no-unsafe-member-access, @typescript-eslint/no-unsafe-call, @typescript-eslint/no-unsafe-argument */
import { InventoryAlertsService } from './inventory-alerts.service';

jest.mock('@app/common', () => ({ PrismaService: class PrismaService {} }));
jest.mock('@prisma/client', () => ({ Prisma: {} }));

describe('InventoryAlertsService.findExpiring', () => {
  it('looks for stocked, expiring products and batches of one business', async () => {
    const prisma: any = {
      inventory: { findMany: jest.fn().mockResolvedValue([{ id: 'p1' }]) },
      inventory_batches: { findMany: jest.fn().mockResolvedValue([{ id: 'b1' }]) },
    };
    const service = new InventoryAlertsService(prisma);

    const before = Date.now();
    const out = await service.findExpiring('biz', 7);

    const pWhere = prisma.inventory.findMany.mock.calls[0][0].where;
    expect(pWhere.business_id).toBe('biz');
    expect(pWhere.quantity).toEqual({ gt: 0 });
    const horizon: Date = pWhere.expiry_date.lte;
    expect(horizon.getTime()).toBeGreaterThanOrEqual(before + 7 * 86400000);

    const bWhere = prisma.inventory_batches.findMany.mock.calls[0][0].where;
    expect(bWhere.business_id).toBe('biz');
    expect(bWhere.remaining_quantity).toEqual({ gt: 0 });
    expect(out).toEqual({ data: { products: [{ id: 'p1' }], batches: [{ id: 'b1' }] } });
  });
});
