
import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';

import { PrismaService } from '@app/common';

@Injectable()
export class ReturnsService {
  constructor(
    private readonly prisma: PrismaService,
  ) {}

  private get db(): any {
    return this.prisma as any;
  }

  // ============================================================
  // GET RETURNS
  // ============================================================

  async findReturns(
    businessId: string,
    saleId?: string,
    limit = 50,
    offset = 0,
  ) {
    const where: any = {
      business_id: businessId,
    };

    if (saleId) {
      where.sale_id = saleId;
    }

    const data = await this.db.returns.findMany({
      where,
      orderBy: {
        created_at: 'desc',
      },
      take: limit,
      skip: offset,
    });

    return { data };
  }

  // ============================================================
  // PROCESS RETURN / REFUND
  // ============================================================

  async createReturn(businessId: string, body: any) {
    const {
      sale_id,
      reason,
      refund_method,
      refund_amount,
      exclude_from_totals,
      items_returned,
      processed_by_id,
      processed_by_name,
      entered_by_id,
      entered_by_name,
      entered_by_email,
      entered_by_role,
      sale_reference,
      sold_by_id,
      sold_by_name,
      customer_id,
      customer_name,
    } = body;

    if (!sale_id || refund_amount === undefined || refund_amount === null) {
      throw new BadRequestException({
        error: 'sale_id and refund_amount are required',
      });
    }

    const refundAmount = Number(refund_amount);

    if (!Number.isFinite(refundAmount) || refundAmount < 0) {
      throw new BadRequestException({
        error: 'Invalid refund amount',
      });
    }

    const items = Array.isArray(items_returned)
      ? items_returned
      : [];

    return this.db.$transaction(
      async (tx: any) => {
        // ------------------------------------------------------
        // 1. Lock sale row
        // ------------------------------------------------------
        // Prevent concurrent return requests from reading and
        // updating the same sale simultaneously.

        const saleRows = await tx.$queryRaw`
          SELECT *
          FROM sales
          WHERE id = ${sale_id}::uuid
            AND business_id = ${businessId}::uuid
          FOR UPDATE
        `;

        if (!saleRows || saleRows.length === 0) {
          throw new NotFoundException({
            error: 'Sale not found',
          });
        }

        const sale = saleRows[0];

        // ------------------------------------------------------
        // 2. Calculate cumulative refund amount
        // ------------------------------------------------------

        const previousReturnAmount =
          Number(sale.return_amount) || 0;

        const newReturnAmount =
          previousReturnAmount + refundAmount;

        const saleTotal =
          Number(sale.final_amount) || 0;

        // ------------------------------------------------------
        // 3. Determine sale refund status
        // ------------------------------------------------------

        const status =
          saleTotal <= 0 ||
          newReturnAmount >= saleTotal - 0.01
            ? 'refunded'
            : 'partially_refunded';

        // ------------------------------------------------------
        // 4. Update returned quantities per product
        // ------------------------------------------------------

        const returnedQuantities: Record<string, number> = {
          ...(sale.returned_quantities &&
          typeof sale.returned_quantities === 'object' &&
          !Array.isArray(sale.returned_quantities)
            ? sale.returned_quantities
            : {}),
        };

        for (const item of items) {
          const productId = item?.productId;
          const quantity = Number(item?.quantity) || 0;

          if (!productId || quantity <= 0) {
            continue;
          }

          returnedQuantities[productId] =
            (Number(returnedQuantities[productId]) || 0) +
            quantity;
        }

        // ------------------------------------------------------
        // 5. Update sale
        // ------------------------------------------------------

        const updatedSale = await tx.sales.update({
          where: {
            id: sale_id,
          },
          data: {
            return_amount: newReturnAmount,
            returned_quantities: returnedQuantities,
            has_return: true,
            status,
            updated_at: new Date(),
          },
        });

        // ------------------------------------------------------
        // 6. Create return record
        // ------------------------------------------------------

        const createdReturn = await tx.returns.create({
          data: {
            business_id: businessId,
            sale_id,

            reason: reason ?? null,
            refund_method: refund_method ?? null,
            refund_amount: refundAmount,
            exclude_from_totals: exclude_from_totals === true,

            items_returned: items,

            processed_by_id: processed_by_id ?? null,
            processed_by_name: processed_by_name ?? null,

            entered_by_id: entered_by_id ?? null,
            entered_by_name: entered_by_name ?? null,
            entered_by_email: entered_by_email ?? null,
            entered_by_role: entered_by_role ?? null,

            sale_reference: sale_reference ?? null,
            sold_by_id: sold_by_id ?? null,
            sold_by_name: sold_by_name ?? null,

            customer_id: customer_id ?? null,
            customer_name: customer_name ?? null,
          },
        });

        // ------------------------------------------------------
        // 7. Return both records
        // ------------------------------------------------------

        return {
          return: createdReturn,
          sale: updatedSale,
        };
      },
      {
        maxWait: 10000,
        timeout: 20000,
      },
    );
  }
}
