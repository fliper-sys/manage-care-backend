import { Injectable } from '@nestjs/common';
import { PrismaService } from '@app/common';

@Injectable()
export class AttendanceService {
  constructor(private readonly prisma: PrismaService) {}

  /** Newest first. limit defaults to 100 and is capped at 500. */
  async list(businessId: string, limit?: string) {
    const take = Math.min(Math.max(parseInt(limit ?? '', 10) || 100, 1), 500);
    return this.prisma.attendance.findMany({
      where: { business_id: businessId },
      orderBy: { timestamp: 'desc' },
      take,
    });
  }
}
