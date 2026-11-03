import {
  Injectable,
  ForbiddenException,
  NotFoundException,
  BadRequestException,
  ConflictException,
} from '@nestjs/common';

import { createHash } from 'crypto';

import { PrismaService } from '@app/common';

import { CreateSaleDto } from '../dto/create-sale.dto';
import { UpdateSaleDto } from '../dto/create-sale.dto';
import { SalesQueryDto } from '../dto/create-sale.dto';

type QueryClient = {
  $queryRawUnsafe<T = unknown>(
    query: string,
    ...values: any[]
  ): Promise<T>;

  $executeRawUnsafe(
    query: string,
    ...values: any[]
  ): Promise<number>;
};

const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const FUEL_PATTERN =
  /(fuel|petrol|diesel|kerosene|petroleum|pump|pms|ago|dpk|gas)/i;

@Injectable()
export class SalesService {
  constructor(private readonly prisma: PrismaService) {}

  // --------------------------------------------------
  // HELPERS
  // --------------------------------------------------

  private formatSale(row: any) {
    return {
      ...row,
      items:
        typeof row.items === 'string'
          ? JSON.parse(row.items)
          : row.items || [],
    };
  }

  private normalizePaymentBreakdown(value: any): string | null {
    if (value === undefined || value === null) {
      return null;
    }

    if (typeof value === 'string') {
      try {
        JSON.parse(value);
        return value;
      } catch {
        return JSON.stringify([]);
      }
    }

    return JSON.stringify(value);
  }

  private deterministicLegacySaleId(
    businessId: string,
    rawId: string,
  ): string {
    const digest = createHash('sha1')
      .update(
        `managecare-sale:${businessId}:${String(rawId)}`,
      )
      .digest();

    const bytes = Buffer.from(digest.subarray(0, 16));

    bytes[6] = (bytes[6] & 0x0f) | 0x50;
    bytes[8] = (bytes[8] & 0x3f) | 0x80;

    const hex = bytes.toString('hex');

    return [
      hex.slice(0, 8),
      hex.slice(8, 12),
      hex.slice(12, 16),
      hex.slice(16, 20),
      hex.slice(20, 32),
    ].join('-');
  }

  private async assertBusinessReadAccess(
    userId: string,
    businessId: string,
    db: QueryClient = this.prisma,
  ): Promise<void> {
    const result = await db.$queryRawUnsafe<any[]>(
      `
        SELECT 1
        FROM businesses b
        LEFT JOIN business_members bm
          ON bm.business_id = b.id
          AND bm.user_id = $2
          AND bm.is_active = true
        WHERE b.id = $1
          AND (
            b.owner_id = $2
            OR bm.user_id IS NOT NULL
          )
        LIMIT 1
      `,
      businessId,
      userId,
    );

    if (!result.length) {
      throw new ForbiddenException(
        'Not permitted to access this business',
      );
    }
  }

  // --------------------------------------------------
  // GET SALES
  // GET /sales/:businessId
  // --------------------------------------------------

  async getSales(
    userId: string,
    businessId: string,
    query: SalesQueryDto,
  ) {
    await this.assertBusinessReadAccess(userId, businessId);

    const page = Math.max(1, Number(query.page) || 1);
    const limit = Math.min(
      500,
      Math.max(1, Number(query.limit) || 20),
    );

    const offset = (page - 1) * limit;

    const {
      status,
      paymentMethod,
      workerId,
      storeId,
      customerId,
      startDate,
      endDate,
    } = query;

    let where = 'WHERE s.business_id = $1';

    const params: any[] = [businessId];

    let paramIndex = 2;

    if (status) {
      where += ` AND s.status = $${paramIndex++}`;
      params.push(status);
    }

    if (paymentMethod) {
      where += ` AND s.payment_method = $${paramIndex++}`;
      params.push(paymentMethod);
    }

    if (workerId) {
      where += ` AND s.worker_id = $${paramIndex++}`;
      params.push(workerId);
    }

    if (storeId) {
      where += ` AND s.store_id = $${paramIndex++}`;
      params.push(storeId);
    }

    if (customerId) {
      where += ` AND s.customer_id = $${paramIndex++}`;
      params.push(customerId);
    }

    if (startDate) {
      where += ` AND s.created_at >= $${paramIndex++}`;
      params.push(startDate);
    }

    if (endDate) {
      where += ` AND s.created_at <= $${paramIndex++}`;
      params.push(endDate);
    }

    // Count using the same filters.

    const countResult = await this.prisma.$queryRawUnsafe<any[]>(
      `
        SELECT COUNT(*)::BIGINT AS count
        FROM sales s
        ${where}
      `,
      ...params,
    );

    const total = Number(countResult[0]?.count || 0);

    // Fetch the sales page first, then fetch items for those sales.

    const pageParams = [...params, limit, offset];

    const salesResult = await this.prisma.$queryRawUnsafe<any[]>(
      `
        SELECT s.*
        FROM sales s
        ${where}
        ORDER BY s.created_at DESC
        LIMIT $${paramIndex++}
        OFFSET $${paramIndex}
      `,
      ...pageParams,
    );

    const saleIds = salesResult.map((sale) => sale.id);

    let itemsBySaleId: Record<string, any[]> = {};

    if (saleIds.length > 0) {
      const itemsResult = await this.prisma.$queryRawUnsafe<any[]>(
        `
          SELECT *
          FROM sale_items
          WHERE sale_id = ANY($1::uuid[])
        `,
        saleIds,
      );

      itemsBySaleId = itemsResult.reduce(
        (acc, item) => {
          (acc[item.sale_id] ||= []).push(item);
          return acc;
        },
        {} as Record<string, any[]>,
      );
    }

    const data = salesResult.map((row) =>
      this.formatSale({
        ...row,
        items: itemsBySaleId[row.id] || [],
      }),
    );

    return {
      data,
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit),
      },
    };
  }

  // --------------------------------------------------
  // SALES SUMMARY
  // GET /sales/:businessId/summary
  // --------------------------------------------------

  async getSalesSummary(
    userId: string,
    businessId: string,
    query: {
      period?: string;
      startDate?: string;
      endDate?: string;
      saleType?: string;
    },
  ) {
    await this.assertBusinessReadAccess(userId, businessId);

    const { period, startDate, endDate, saleType } = query;

    let dateFilter: string;

    const params: any[] = [businessId];

    if (startDate && endDate) {
      params.push(startDate, endDate);

      dateFilter =
        's.created_at >= $2 AND s.created_at <= $3';
    } else if (period === 'today') {
      dateFilter = `
        s.created_at >= CURRENT_DATE
        AND s.created_at < CURRENT_DATE + INTERVAL '1 day'
      `;
    } else if (period === 'week') {
      dateFilter = `
        s.created_at >= date_trunc('week', CURRENT_DATE)
      `;
    } else {
      // Default to current month.

      dateFilter = `
        s.created_at >= date_trunc('month', CURRENT_DATE)
      `;
    }

    const saleTypeFilter = saleType
      ? ` AND s.sale_type = $${params.push(saleType)}`
      : '';

    const result = await this.prisma.$queryRawUnsafe<any[]>(
      `
        SELECT
          COUNT(*)::INTEGER AS total_transactions,

          COALESCE(
            SUM(s.final_amount),
            0
          )::DECIMAL(12,2) AS total_revenue,

          COALESCE(
            AVG(s.final_amount),
            0
          )::DECIMAL(12,2) AS average_sale,

          COALESCE(
            SUM(s.discount_amount),
            0
          )::DECIMAL(12,2) AS total_discounts,

          JSONB_OBJECT_AGG(
            COALESCE(s.payment_method, 'unknown'),
            COALESCE(pmt.total, 0)
          ) AS payment_breakdown

        FROM sales s

        LEFT JOIN (
          SELECT
            payment_method,
            SUM(final_amount)::DECIMAL(12,2) AS total

          FROM sales s

          WHERE business_id = $1
            AND ${dateFilter}
            ${saleTypeFilter}

          GROUP BY payment_method
        ) pmt
          ON pmt.payment_method = s.payment_method

        WHERE s.business_id = $1
          AND s.status = 'completed'
          AND ${dateFilter}
          ${saleTypeFilter}

        GROUP BY s.business_id
      `,
      ...params,
    );

    if (result.length === 0) {
      return {
        total_transactions: 0,
        total_revenue: 0,
        average_sale: 0,
        total_discounts: 0,
        payment_breakdown: {},
      };
    }

    return result[0];
  }

  // --------------------------------------------------
  // DAILY SALES BREAKDOWN
  // GET /sales/:businessId/daily/:date
  // --------------------------------------------------

  async getDailySales(
    userId: string,
    businessId: string,
    date: string,
  ) {
    await this.assertBusinessReadAccess(userId, businessId);

    const result = await this.prisma.$queryRawUnsafe<any[]>(
      `
        SELECT *
        FROM get_daily_sales_summary($1, $2::DATE)
      `,
      businessId,
      date,
    );

    return (
      result[0] || {
        total_sales: 0,
        transaction_count: 0,
        average_sale: 0,
        payment_breakdown: [],
      }
    );
  }

  // --------------------------------------------------
  // GET SINGLE SALE
  // GET /sales/:businessId/:id
  // --------------------------------------------------

  async getSale(
    userId: string,
    businessId: string,
    id: string,
  ) {
    await this.assertBusinessReadAccess(userId, businessId);

    if (!UUID_RE.test(id)) {
      throw new NotFoundException('Sale not found');
    }

    const result = await this.prisma.$queryRawUnsafe<any[]>(
      `
        SELECT
          s.*,
          COALESCE(
            json_agg(si.*) FILTER (WHERE si.id IS NOT NULL),
            '[]'
          ) AS items

        FROM sales s

        LEFT JOIN sale_items si
          ON si.sale_id = s.id

        WHERE s.id = $1
          AND s.business_id = $2

        GROUP BY s.id
      `,
      id,
      businessId,
    );

    if (!result.length) {
      throw new NotFoundException('Sale not found');
    }

    return this.formatSale(result[0]);
  }

  // --------------------------------------------------
  // CREATE SALE
  // POST /sales/:businessId
  // --------------------------------------------------

  async createSale(
    userId: string,
    businessId: string,
    dto: CreateSaleDto,
  ) {
    await this.assertBusinessReadAccess(userId, businessId);

    const body: any = { ...dto };

    // Support camelCase and snake_case clients.

    const aliases: Record<string, string> = {
      customer_id: 'customerId',
      store_id: 'storeId',
      worker_id: 'workerId',
      worker_name: 'workerName',
      total_amount: 'totalAmount',
      discount_amount: 'discountAmount',
      tax_amount: 'taxAmount',
      final_amount: 'finalAmount',
      payment_method: 'paymentMethod',
      payment_breakdown: 'paymentBreakdown',
      created_by: 'createdBy',
      created_at: 'createdAt',
      sale_type: 'saleType',
    };

    for (const [snake, camel] of Object.entries(aliases)) {
      body[snake] ??= body[camel];
    }

    // Support legacy amount aliases.

    body.final_amount ??= body.finalAmount ??
      body.totalAmount ?? body.total;

    body.payment_method ??= body.paymentMethod;

    if (
      body.final_amount === undefined ||
      body.payment_method === undefined ||
      body.payment_method === null ||
      body.payment_method === ''
    ) {
      throw new BadRequestException(
        'final_amount and payment_method are required',
      );
    }

    // Normalize sale items.

    const items = Array.isArray(body.items)
      ? body.items.map((raw: any) => {
          const item = raw && typeof raw === 'object'
            ? raw
            : {};

          return {
            ...item,

            product_id:
              item.product_id ?? item.productId ?? null,

            product_name:
              item.product_name ??
              item.productName ??
              item.name,

            unit_price:
              item.unit_price ??
              item.unitPrice ??
              item.price,

            sale_unit_multiplier:
              item.sale_unit_multiplier ??
              item.saleUnitMultiplier ??
              1,

            pricing_mode:
              item.pricing_mode ??
              item.pricingMode ??
              null,

            inventory_unit:
              item.inventory_unit ??
              item.inventoryUnit ??
              item.unit ??
              null,

            sale_unit:
              item.sale_unit ??
              item.saleUnit ??
              item.unit ??
              null,
          };
        })
      : [];

    const {
      id: rawId,
      customer_id,
      store_id,
      worker_id,
      worker_name,
      total_amount,
      discount_amount,
      tax_amount,
      final_amount,
      payment_method,
      payment_breakdown,
      status,
      notes,
      created_by,
      created_at,
      sale_type,
    } = body;

    // Detect fuel category.

    let saleType = sale_type || 'retail';

    if (
      !body.sale_type &&
      FUEL_PATTERN.test(body.category || '')
    ) {
      saleType = 'fuel';
    }

    // Convert legacy IDs into deterministic UUIDs.

    const id = rawId
      ? UUID_RE.test(rawId)
        ? rawId
        : this.deterministicLegacySaleId(
            businessId,
            rawId,
          )
      : null;

    // Validate client timestamp.

    const parsedCreatedAt = created_at
      ? new Date(created_at)
      : null;

    const validCreatedAt =
      parsedCreatedAt &&
      !Number.isNaN(parsedCreatedAt.getTime())
        ? parsedCreatedAt
        : null;

    return this.prisma.$transaction(
      async (tx) => {
        const db = tx as unknown as QueryClient;

        // --------------------------------------------------
        // IDEMPOTENCY CHECK
        // --------------------------------------------------

        if (id) {
          const existing = await db.$queryRawUnsafe<any[]>(
            `
              SELECT *
              FROM sales
              WHERE id = $1
                AND business_id = $2
              FOR UPDATE
            `,
            id,
            businessId,
          );

          if (existing.length > 0) {
            const existingItems =
              await db.$queryRawUnsafe<any[]>(
                `
                  SELECT *
                  FROM sale_items
                  WHERE sale_id = $1
                `,
                id,
              );

            return {
              ...existing[0],
              items: existingItems,
              alreadyExisted: true,
            };
          }
        }

        // --------------------------------------------------
        // LOCK AND IDENTIFY INVENTORY PRODUCTS
        // --------------------------------------------------

        const firstItem = items.length > 0
          ? items[0]
          : null;

        const productIds = [
          ...new Set(
            items
              .map((item: any) => item.product_id)
              .filter(
                (productId: any) =>
                  productId && UUID_RE.test(productId),
              ),
          ),
        ];

        let productsResult: any[] = [];

        if (productIds.length > 0) {
          productsResult = await db.$queryRawUnsafe<any[]>(
            `
              SELECT id, category, name, unit
              FROM inventory
              WHERE business_id = $1
                AND id = ANY($2::uuid[])
              ORDER BY id
              FOR UPDATE
            `,
            businessId,
            productIds,
          );
        }

        const fuelProductIds = new Set(
          productsResult
            .filter((product) =>
              FUEL_PATTERN.test(
                `${product.category || ''} ${
                  product.name || ''
                } ${product.unit || ''}`,
              ),
            )
            .map((product) => product.id),
        );

        const isFuelSale =
          FUEL_PATTERN.test(saleType) ||
          fuelProductIds.size > 0;

        if (isFuelSale && !firstItem) {
          throw new BadRequestException(
            'Fuel sale must include at least one inventory item',
          );
        }

        const finalAmountNumber =
          Number.parseFloat(final_amount) || 0;

        // --------------------------------------------------
        // FUEL SALE VALIDATION
        // --------------------------------------------------

        if (
          isFuelSale &&
          firstItem &&
          finalAmountNumber > 0
        ) {
          const productId = firstItem.product_id || null;

          const quantity =
            Number.parseFloat(firstItem.quantity) || 0;

          if (!productId || !UUID_RE.test(productId)) {
            throw new BadRequestException(
              'Fuel sale item must reference a valid inventory product',
            );
          }

          const productResult =
            await db.$queryRawUnsafe<any[]>(
              `
                SELECT id
                FROM inventory
                WHERE id = $1
                  AND business_id = $2
                FOR UPDATE
              `,
              productId,
              businessId,
            );

          if (!productResult.length) {
            throw new BadRequestException(
              'Fuel product was not found in this business inventory',
            );
          }

          // Detect possible duplicate fuel transactions.

          const duplicate = await db.$queryRawUnsafe<any[]>(
            `
              SELECT
                s.*,
                COALESCE(
                  json_agg(si.*) FILTER (WHERE si.id IS NOT NULL),
                  '[]'
                ) AS items

              FROM sales s

              LEFT JOIN sale_items si
                ON si.sale_id = s.id

              WHERE s.business_id = $1

                AND LOWER(
                  COALESCE(s.sale_type, '')
                ) ~ '(fuel|petrol|diesel|kerosene|petroleum|pump|pms|ago|dpk|gas)'

                AND ABS(
                  COALESCE(s.final_amount, 0) - $2
                ) < 0.01

                AND COALESCE(s.worker_id::text, '') =
                    COALESCE($3::text, '')

                AND s.created_at BETWEEN
                  COALESCE($4::timestamptz, NOW())
                    - INTERVAL '2 minutes'

                  AND COALESCE($4::timestamptz, NOW())
                    + INTERVAL '2 minutes'

                AND EXISTS (
                  SELECT 1
                  FROM sale_items dsi
                  WHERE dsi.sale_id = s.id

                    AND COALESCE(dsi.product_id::text, '') =
                        COALESCE($5::text, '')

                    AND ABS(
                      COALESCE(dsi.quantity, 0) - $6
                    ) < 0.000001
                )

              GROUP BY s.id
              ORDER BY s.created_at DESC
              LIMIT 1
            `,
            businessId,
            finalAmountNumber,
            worker_id || null,
            validCreatedAt,
            productId,
            quantity,
          );

          if (duplicate.length > 0) {
            return {
              ...duplicate[0],
              items: duplicate[0].items || [],
              alreadyExisted: true,
              duplicateMatchedBy:
                'time_amount_product_quantity',
            };
          }
        }

        // --------------------------------------------------
        // INSERT SALE
        // --------------------------------------------------

        const saleResult = await db.$queryRawUnsafe<any[]>(
          `
            INSERT INTO sales (
              id,
              business_id,
              customer_id,
              store_id,
              worker_id,
              worker_name,
              total_amount,
              discount_amount,
              tax_amount,
              final_amount,
              payment_method,
              payment_breakdown,
              status,
              notes,
              created_by,
              sale_type,
              created_at
            )

            VALUES (
              COALESCE($1, uuid_generate_v4()),
              $2, $3, $4, $5, $6,
              $7, $8, $9, $10,
              $11,
              COALESCE($12::jsonb, '[]'::jsonb),
              $13, $14, $15, $16,
              COALESCE($17, NOW())
            )

            ON CONFLICT (id) DO NOTHING

            RETURNING *
          `,
          id,
          businessId,
          customer_id || null,
          store_id || null,
          worker_id || null,
          worker_name || null,
          total_amount || final_amount,
          discount_amount || 0,
          tax_amount || 0,
          final_amount,
          payment_method,
          this.normalizePaymentBreakdown(payment_breakdown),
          status || 'completed',
          notes || null,
          created_by || worker_id || userId,
          saleType,
          validCreatedAt,
        );

        // --------------------------------------------------
        // HANDLE CONCURRENT ID COLLISION
        // --------------------------------------------------

        if (saleResult.length === 0 && id) {
          const existing = await db.$queryRawUnsafe<any[]>(
            `
              SELECT *
              FROM sales
              WHERE id = $1
                AND business_id = $2
            `,
            id,
            businessId,
          );

          if (!existing.length) {
            throw new ConflictException(
              'Sale id is already used by another business',
            );
          }

          const existingItems =
            await db.$queryRawUnsafe<any[]>(
              `
                SELECT *
                FROM sale_items
                WHERE sale_id = $1
              `,
              id,
            );

          return {
            ...existing[0],
            items: existingItems,
            alreadyExisted: true,
          };
        }

        const sale = saleResult[0];

        // --------------------------------------------------
        // INSERT SALE ITEMS
        // --------------------------------------------------

        for (const item of items) {
          const productId =
            item.product_id &&
            UUID_RE.test(item.product_id)
              ? item.product_id
              : null;

          const quantity = Number(item.quantity);

          const multiplier = Number(
            item.sale_unit_multiplier ?? 1,
          );

          if (
            !Number.isFinite(quantity) ||
            quantity <= 0 ||
            !Number.isFinite(multiplier) ||
            multiplier <= 0
          ) {
            throw new BadRequestException(
              'Sale item quantity must be greater than zero',
            );
          }

          if (
            isFuelSale &&
            (!productId || !fuelProductIds.has(productId)) &&
            !FUEL_PATTERN.test(saleType)
          ) {
            throw new BadRequestException(
              'Fuel sale item must reference a valid inventory product',
            );
          }

          await db.$executeRawUnsafe(
            `
              INSERT INTO sale_items (
                sale_id,
                product_id,
                product_name,
                quantity,
                unit_price,
                discount,
                total,
                pricing_mode,
                inventory_unit,
                sale_unit,
                sale_unit_multiplier
              )

              VALUES (
                $1, $2, $3, $4, $5, $6,
                $7, $8, $9, $10, $11
              )
            `,
            sale.id,
            productId,
            item.product_name,
            quantity,
            item.unit_price,
            item.discount || 0,
            item.total,
            item.pricing_mode || null,
            item.inventory_unit || null,
            item.sale_unit || null,
            multiplier,
          );

          // Normal inventory products are deducted here.
          // Fuel inventory is handled by the existing DB trigger.

          if (
            productId &&
            !fuelProductIds.has(productId) &&
            !FUEL_PATTERN.test(saleType)
          ) {
            const qty = quantity * multiplier;

            await db.$executeRawUnsafe(
              `
                UPDATE inventory
                SET
                  quantity = GREATEST(0, quantity - $1),
                  updated_at = NOW()
                WHERE id = $2
                  AND business_id = $3
              `,
              qty,
              productId,
              businessId,
            );
          }
        }

        // --------------------------------------------------
        // UPDATE CUSTOMER PURCHASE TOTALS
        // --------------------------------------------------

        if (customer_id) {
          await db.$executeRawUnsafe(
            `
              UPDATE customers
              SET
                total_purchases =
                  total_purchases + $1,

                total_spent =
                  total_spent + $1,

                updated_at = NOW()

              WHERE id = $2
                AND business_id = $3
            `,
            final_amount,
            customer_id,
            businessId,
          );
        }

        return {
          ...sale,
          items,
        };
      },
      {
        maxWait: 10000,
        timeout: 30000,
      },
    );
  }

  // --------------------------------------------------
  // UPDATE SALE METADATA
  // PUT /sales/:businessId/:id
  // --------------------------------------------------

  async updateSale(
    userId: string,
    businessId: string,
    id: string,
    dto: UpdateSaleDto,
  ) {
    await this.assertBusinessReadAccess(userId, businessId);

    if (!UUID_RE.test(id)) {
      throw new NotFoundException('Sale not found');
    }

    const allowedFields: Record<string, any> = {
      customer_id: dto.customer_id,
      store_id: dto.store_id,
      worker_id: dto.worker_id,
      worker_name: dto.worker_name,
      total_amount: dto.total_amount,
      discount_amount: dto.discount_amount,
      tax_amount: dto.tax_amount,
      final_amount: dto.final_amount,
      payment_method: dto.payment_method,
      status: dto.status,
      notes: dto.notes,
    };

    const fields: string[] = [];
    const params: any[] = [];

    let paramIndex = 1;

    for (const [column, value] of Object.entries(allowedFields)) {
      if (value !== undefined) {
        fields.push(`${column} = $${paramIndex++}`);
        params.push(value);
      }
    }

    if (dto.payment_breakdown !== undefined) {
      fields.push(
        `payment_breakdown = $${paramIndex++}::jsonb`,
      );

      params.push(
        this.normalizePaymentBreakdown(
          dto.payment_breakdown,
        ),
      );
    }

    if (fields.length === 0) {
      throw new BadRequestException(
        'No fields to update',
      );
    }

    fields.push('updated_at = NOW()');

    params.push(id, businessId);

    const result = await this.prisma.$queryRawUnsafe<any[]>(
      `
        UPDATE sales
        SET ${fields.join(', ')}

        WHERE id = $${paramIndex++}
          AND business_id = $${paramIndex}

        RETURNING *
      `,
      ...params,
    );

    if (!result.length) {
      throw new NotFoundException('Sale not found');
    }

    return result[0];
  }

  // --------------------------------------------------
  // DELETE SALE
  // DELETE /sales/:businessId/:id
  // --------------------------------------------------

  async deleteSale(
    userId: string,
    businessId: string,
    id: string,
    reason?: string,
  ) {
    await this.assertBusinessReadAccess(userId, businessId);

    if (!UUID_RE.test(id)) {
      throw new NotFoundException('Sale not found');
    }

    return this.prisma.$transaction(
      async (tx) => {
        const db = tx as unknown as QueryClient;

        // Lock sale.

        const saleResult = await db.$queryRawUnsafe<any[]>(
          `
            SELECT *
            FROM sales
            WHERE id = $1
              AND business_id = $2
            FOR UPDATE
          `,
          id,
          businessId,
        );

        if (!saleResult.length) {
          throw new NotFoundException('Sale not found');
        }

        const sale = saleResult[0];

        // Fetch sale items.

        const itemsResult =
          await db.$queryRawUnsafe<any[]>(
            `
              SELECT *
              FROM sale_items
              WHERE sale_id = $1
            `,
            id,
          );

        // Restore inventory.

        for (const item of itemsResult) {
          if (item.product_id) {
            const quantity =
              Number.parseFloat(item.quantity) *
              Number.parseFloat(
                item.sale_unit_multiplier || 1,
              );

            await db.$executeRawUnsafe(
              `
                UPDATE inventory
                SET
                  quantity = quantity + $1,
                  updated_at = NOW()

                WHERE id = $2
                  AND business_id = $3
              `,
              quantity,
              item.product_id,
              businessId,
            );
          }
        }

        // Save deletion audit record.

        await db.$executeRawUnsafe(
          `
            INSERT INTO sale_deletions (
              business_id,
              sale_id,
              deleted_by,
              reason,
              sale_snapshot,
              items_snapshot
            )

            VALUES (
              $1, $2, $3, $4,
              $5::jsonb,
              $6::jsonb
            )
          `,
          businessId,
          id,
          userId,
          reason || null,
          JSON.stringify(sale),
          JSON.stringify(itemsResult),
        );

        // Delete sale.

        await db.$executeRawUnsafe(
          `
            DELETE FROM sales
            WHERE id = $1
              AND business_id = $2
          `,
          id,
          businessId,
        );

        return {
          message: 'Sale deleted successfully',
          id,
        };
      },
      {
        maxWait: 10000,
        timeout: 30000,
      },
    );
  }
}