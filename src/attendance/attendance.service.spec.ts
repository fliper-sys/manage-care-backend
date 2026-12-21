jest.mock('@app/common', () => ({ PrismaService: class PrismaService {} }));

import { AttendanceService } from './attendance.service';

describe('AttendanceService', () => {
  const findMany = jest.fn().mockResolvedValue([]);
  const service = new AttendanceService({
    attendance: { findMany },
  } as never);

  beforeEach(() => findMany.mockClear());

  it('scopes to the business, newest first, default 100', async () => {
    await service.list('b1');
    expect(findMany).toHaveBeenCalledWith({
      where: { business_id: 'b1' },
      orderBy: { timestamp: 'desc' },
      take: 100,
    });
  });

  it('caps the limit at 500 and rejects nonsense', async () => {
    await service.list('b1', '9999');
    expect(findMany.mock.calls[0][0].take).toBe(500);
    await service.list('b1', 'abc');
    expect(findMany.mock.calls[1][0].take).toBe(100);
    await service.list('b1', '-5');
    expect(findMany.mock.calls[2][0].take).toBe(1);
  });
});
