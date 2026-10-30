
import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '@app/common';

interface CreateReorderDto {
  product_id?: string;
  product_name?: string;
  quantity?: number | string;
  source?: string;
}

@Injectable()
export class ReordersService {
  constructor(private readonly prisma: PrismaService) {}

  /**
   * GET /api/reorders/:businessId
   * List reorders, optionally filtered by status.
   */
  async getReorders(
    businessId: string,
    status?: string,
  ) {
    const rows = await this.prisma.$queryRaw<any[]>(
      Prisma.sql`
        SELECT *
        FROM reorders
        WHERE business_id = ${businessId}
        ${
          status
            ? Prisma.sql`AND status = ${status}`
            : Prisma.empty
        }
        ORDER BY created_at DESC
      `,
    );

    return { data: rows };
  }

  /**
   * POST /api/reorders/:businessId
   * Create a reorder.
   */
  async createReorder(
    businessId: string,
    dto: CreateReorderDto,
  ) {
    if (
      !dto.product_id ||
      !dto.product_name ||
      dto.quantity === undefined ||
      dto.quantity === null
    ) {
      throw new BadRequestException(
        'product_id, product_name and quantity are required',
      );
    }

    const rows = await this.prisma.$queryRaw<any[]>(
      Prisma.sql`
        INSERT INTO reorders (
          business_id,
          product_id,
          product_name,
          quantity,
          source
        )
        VALUES (
          ${businessId},
          ${dto.product_id},
          ${dto.product_name},
          ${dto.quantity},
          ${dto.source || 'alert'}
        )
        RETURNING *
      `,
    );

    return rows[0];
  }

  /**
   * PATCH /api/reorders/:businessId/:id/receive
   * Mark a reorder as received.
   */
  async receiveReorder(
    businessId: string,
    id: string,
  ) {
    const rows = await this.prisma.$queryRaw<any[]>(
      Prisma.sql`
        UPDATE reorders
        SET
          status = 'received',
          updated_at = NOW()
        WHERE id = ${id}
          AND business_id = ${businessId}
        RETURNING *
      `,
    );

    if (rows.length === 0) {
      throw new NotFoundException('Reorder not found');
    }

    return rows[0];
  }
}
