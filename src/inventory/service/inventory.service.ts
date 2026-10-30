
import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { PrismaService } from '@app/common';

@Injectable()
export class InventoryService {
  constructor(private readonly prisma: PrismaService) {}

  // -------------------------------------------------------
  // HELPERS
  // -------------------------------------------------------

  private async ensureInventoryItem(businessId: string, id: string) {
    const item = await this.prisma.inventory.findFirst({
      where: { id, business_id: businessId },
    });

    if (!item) {
      throw new NotFoundException('Inventory item not found');
    }

    return item;
  }

  private getPagination(page?: number, limit?: number) {
    const safeLimit = Math.min(100, Math.max(1, Number(limit) || 20));
    const safePage = Math.max(1, Number(page) || 1);

    return {
      page: safePage,
      limit: safeLimit,
      offset: (safePage - 1) * safeLimit,
    };
  }

  // -------------------------------------------------------
  // GET INVENTORY
  // -------------------------------------------------------

  // async findAll(
  //   businessId: string,
  //   query: {
  //     page?: number;
  //     limit?: number;
  //     category?: string;
  //     storeId?: string;
  //     search?: string;
  //     lowStock?: string;
  //     includeInactive?: string;
  //   },
  // ) {
  //   const { page, limit, offset } = this.getPagination(
  //     query.page,
  //     query.limit,
  //   );

  //   const where: any = {
  //     business_id: businessId,
  //   };

  //   if (query.includeInactive !== 'true') {
  //     where.is_active = true;
  //   }

  //   if (query.category) {
  //     where.category = query.category;
  //   }

  //   if (query.storeId) {
  //     where.store_id = query.storeId;
  //   }

  //   if (query.search) {
  //     where.OR = [
  //       { name: { contains: query.search, mode: 'insensitive' } },
  //       { sku: { contains: query.search, mode: 'insensitive' } },
  //       { barcode: { contains: query.search, mode: 'insensitive' } },
  //     ];
  //   }

  //   if (query.lowStock === 'true') {
  //     where.AND = [
  //       { min_stock_level: { gt: 0 } },
  //       {
  //         quantity: {
  //           lte: 0,
  //         },
  //       },
  //     ];
  //   }

  //   // Low-stock comparison must compare two database columns.
  //   // Prisma's normal filters do not support this comparison directly.
  //   const [items, total] = await Promise.all([
  //     this.prisma.inventory.findMany({
  //       where: {
  //         ...where,
  //         ...(query.lowStock === 'true'
  //           ? {
  //               quantity: undefined,
  //             }
  //           : {}),
  //       },
  //       orderBy: { name: 'asc' },
  //       skip: offset,
  //       take: limit,
  //     }),
  //     this.prisma.inventory.count({ where }),
  //   ]);

  //   let data = items;

  //   if (query.lowStock === 'true') {
  //     data = await this.prisma.$queryRaw<any[]>`
  //       SELECT *
  //       FROM inventory
  //       WHERE business_id = ${businessId}::uuid
  //         AND is_active = true
  //         AND quantity <= min_stock_level
  //         AND min_stock_level > 0
  //         ${query.category ? this.prisma.$queryRaw`AND category = ${query.category}` : this.prisma.$queryRaw``}
  //       ORDER BY name ASC
  //       LIMIT ${limit} OFFSET ${offset}
  //     `;

  //     // Apply other filters through the regular Prisma query
  //     // in the normal inventory listing path.
  //   }

  //   return {
  //     data,
  //     pagination: {
  //       page,
  //       limit,
  //       total:
  //         query.lowStock === 'true'
  //           ? await this.prisma.$queryRaw<any[]>`
  //               SELECT COUNT(*)::int AS count
  //               FROM inventory
  //               WHERE business_id = ${businessId}::uuid
  //                 AND is_active = true
  //                 AND quantity <= min_stock_level
  //                 AND min_stock_level > 0
  //             `.then((r) => r[0].count)
  //           : total,
  //       totalPages: Math.ceil(total / limit),
  //     },
  //   };
  // }

async findAll(
  businessId: string,
  query: {
    page?: number;
    limit?: number;
    category?: string;
    storeId?: string;
    search?: string;
    lowStock?: string;
    includeInactive?: string;
  },
) {
  const { page, limit, offset } = this.getPagination(
    query.page,
    query.limit,
  );

  const includeInactive = query.includeInactive === 'true';
  const lowStock = query.lowStock === 'true';

  const category = query.category || null;
  const storeId = query.storeId || null;
  const search = query.search || null;

  const where = `
    business_id = $1::uuid
    AND ($2::boolean OR is_active = true)
    AND ($3::text IS NULL OR category = $3)
    AND ($4::uuid IS NULL OR store_id = $4::uuid)
    AND (
      $5::text IS NULL
      OR name ILIKE '%' || $5 || '%'
      OR sku ILIKE '%' || $5 || '%'
      OR barcode ILIKE '%' || $5 || '%'
    )
    AND (
      NOT $6::boolean
      OR (quantity <= min_stock_level AND min_stock_level > 0)
    )
  `;

  const params = [
    businessId,
    includeInactive,
    category,
    storeId,
    search,
    lowStock,
  ];

  const [data, countResult] = await Promise.all([
    this.prisma.$queryRawUnsafe<any[]>(
      `
        SELECT *
        FROM inventory
        WHERE ${where}
        ORDER BY name ASC
        LIMIT $7 OFFSET $8
      `,
      ...params,
      limit,
      offset,
    ),

    this.prisma.$queryRawUnsafe<any[]>(
      `
        SELECT COUNT(*)::int AS count
        FROM inventory
        WHERE ${where}
      `,
      ...params,
    ),
  ]);

  const total = Number(countResult[0]?.count || 0);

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


  // -------------------------------------------------------
  // FUEL STOCK HISTORY
  // -------------------------------------------------------

  async getFuelStockHistory(businessId: string, limit?: number) {
    const safeLimit = Math.min(
      500,
      Math.max(1, Number(limit) || 200),
    );

    const data = await this.prisma.$queryRaw<any[]>`
      SELECT
        h.id,
        h.inventory_id,
        h.change_type,
        h.quantity_change,
        h.quantity_after,
        h.performed_by_id,
        h.performed_by_name,
        h.created_at,
        h.metadata,
        COALESCE(h.metadata->>'product_name', i.name) AS product_name,
        COALESCE(h.metadata->>'category', i.category) AS category,
        COALESCE(h.metadata->>'unit', i.unit) AS unit
      FROM inventory_history h
      LEFT JOIN inventory i
        ON i.id = h.inventory_id
        AND i.business_id = h.business_id
      WHERE h.business_id = ${businessId}::uuid
        AND h.metadata->>'source' = 'fuel_stock'
      ORDER BY h.created_at DESC
      LIMIT ${safeLimit}
    `;

    return { data };
  }

  // -------------------------------------------------------
  // BAKERY RESUPPLIES
  // -------------------------------------------------------

  async getBakeryResupplies(
    businessId: string,
    query: {
      page?: number;
      limit?: number;
      baker_id?: string;
    },
  ) {
    const { page, limit, offset } = this.getPagination(
      query.page,
      query.limit,
    );

    const where: any = { business_id: businessId };

    if (query.baker_id) {
      where.baker_id = query.baker_id;
    }

    const [data, total] = await Promise.all([
      this.prisma.bakery_resupplies.findMany({
        where,
        orderBy: { created_at: 'desc' },
        skip: offset,
        take: limit,
      }),
      this.prisma.bakery_resupplies.count({ where }),
    ]);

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

  // -------------------------------------------------------
  // GET SINGLE INVENTORY ITEM
  // -------------------------------------------------------

  async findOne(businessId: string, id: string) {
    return this.ensureInventoryItem(businessId, id);
  }

  // -------------------------------------------------------
  // GENERATE SKU
  // -------------------------------------------------------

  private async generateSku(businessId: string): Promise<string> {
    const business = await this.prisma.businesses.update({
      where: { id: businessId },
      data: {
        last_sku_number: { increment: 1 },
      },
      select: {
        last_sku_number: true,
      },
    });

    const number =
      business.last_sku_number || Math.floor(Math.random() * 99999);

    return `SKU-${String(number).padStart(5, '0')}`;
  }

  // -------------------------------------------------------
  // CREATE / UPSERT INVENTORY ITEM
  // -------------------------------------------------------

  async create(businessId: string, body: any) {
    const {
      id,
      name,
      sku,
      barcode,
      category,
      description,
      unit_price,
      cost_price,
      quantity,
      min_stock_level,
      unit,
      expiry_date,
      store_id,
      metadata,
    } = body;

    if (!name || unit_price === undefined || unit_price === null) {
      throw new BadRequestException('Name and unit_price are required');
    }

    const finalSku =
      sku?.trim() || (await this.generateSku(businessId));

    const data: any = {
      business_id: businessId,
      name,
      sku: finalSku,
      barcode: barcode || null,
      category: category || null,
      description: description || null,
      unit_price,
      cost_price: cost_price ?? 0,
      quantity: quantity ?? 0,
      min_stock_level: min_stock_level ?? 0,
      unit: unit || 'pcs',
      expiry_date: expiry_date ? new Date(expiry_date) : null,
      store_id: store_id || null,
      metadata: metadata ?? {},
    };

    if (id) {
      return this.prisma.$transaction(async (tx) => {
        const existing = await tx.inventory.findUnique({
          where: { id },
        });

        if (existing && existing.business_id !== businessId) {
          throw new BadRequestException(
            'Inventory item does not belong to this business',
          );
        }

        if (existing) {
          return tx.inventory.update({
            where: { id },
            data: {
              ...data,
              metadata: {
                ...(typeof existing.metadata === 'object' &&
                existing.metadata !== null
                  ? existing.metadata
                  : {}),
                ...(metadata || {}),
              },
              updated_at: new Date(),
            },
          });
        }

        return tx.inventory.create({
          data: {
            id,
            ...data,
          },
        });
      });
    }

    return this.prisma.inventory.create({ data });
  }

  // -------------------------------------------------------
  // UPDATE INVENTORY ITEM
  // -------------------------------------------------------

  async update(businessId: string, id: string, body: any) {
    const existing = await this.ensureInventoryItem(businessId, id);

    const allowedFields = [
      'name',
      'sku',
      'barcode',
      'category',
      'description',
      'unit_price',
      'cost_price',
      'quantity',
      'min_stock_level',
      'unit',
      'store_id',
      'is_active',
    ];

    const data: any = {};

    for (const field of allowedFields) {
      if (body[field] !== undefined) {
        data[field] = body[field];
      }
    }

    if (body.expiry_date !== undefined) {
      data.expiry_date = body.expiry_date
        ? new Date(body.expiry_date)
        : null;
    }

    if (body.metadata !== undefined) {
      data.metadata = {
        ...(typeof existing.metadata === 'object' &&
        existing.metadata !== null
          ? existing.metadata
          : {}),
        ...body.metadata,
      };
    }

    if (Object.keys(data).length === 0) {
      throw new BadRequestException('No fields to update');
    }

    data.updated_at = new Date();

    return this.prisma.inventory.update({
      where: { id },
      data,
    });
  }

  // -------------------------------------------------------
  // SOFT DELETE
  // -------------------------------------------------------

  async remove(businessId: string, id: string) {
    await this.ensureInventoryItem(businessId, id);

    await this.prisma.inventory.update({
      where: { id },
      data: {
        is_active: false,
        updated_at: new Date(),
      },
    });

    return {
      message: 'Inventory item deleted',
      id,
    };
  }

  // -------------------------------------------------------
  // UPDATE STOCK QUANTITY
  // -------------------------------------------------------

  async updateQuantity(
    businessId: string,
    id: string,
    body: {
      quantity: number;
      operation?: string;
    },
  ) {
    const { quantity, operation } = body;

    if (quantity === undefined || quantity === null || Number.isNaN(Number(quantity))) {
      throw new BadRequestException('Quantity is required');
    }

    await this.ensureInventoryItem(businessId, id);

    let data: any;

    if (operation === 'increment') {
      data = {
        quantity: { increment: Number(quantity) },
      };
    } else if (operation === 'decrement') {
      // Use an atomic database update to prevent negative stock.
      return this.prisma.$transaction(async (tx) => {
        await tx.$executeRaw`
          UPDATE inventory
          SET quantity = GREATEST(0, quantity - ${Number(quantity)}),
              updated_at = NOW()
          WHERE id = ${id}::uuid
            AND business_id = ${businessId}::uuid
        `;

        return tx.inventory.findFirst({
          where: { id, business_id: businessId },
        });
      });
    } else {
      data = {
        quantity: Number(quantity),
      };
    }

    return this.prisma.inventory.update({
      where: { id },
      data: {
        ...data,
        updated_at: new Date(),
      },
    });
  }

  // -------------------------------------------------------
  // ADD INVENTORY HISTORY
  // -------------------------------------------------------

  async addHistory(
    businessId: string,
    id: string,
    body: any,
  ) {
    await this.ensureInventoryItem(businessId, id);

    const {
      change_type,
      quantity_change,
      quantity_after,
      notes,
      performed_by_id,
      performed_by_name,
      ...rest
    } = body || {};

    return this.prisma.inventory_history.create({
      data: {
        business_id: businessId,
        inventory_id: id,
        change_type: change_type || 'adjustment',
        quantity_change: quantity_change ?? null,
        quantity_after: quantity_after ?? null,
        notes: notes || null,
        performed_by_id: performed_by_id || null,
        performed_by_name: performed_by_name || null,
        metadata: rest || {},
      },
    });
  }

  // -------------------------------------------------------
  // GET INVENTORY HISTORY
  // -------------------------------------------------------

  async getHistory(
    businessId: string,
    id: string,
    query: {
      page?: number;
      limit?: number;
    },
  ) {
    await this.ensureInventoryItem(businessId, id);

    const { page, limit, offset } = this.getPagination(
      query.page,
      query.limit,
    );

    const data = await this.prisma.inventory_history.findMany({
      where: {
        business_id: businessId,
        inventory_id: id,
      },
      orderBy: { created_at: 'desc' },
      skip: offset,
      take: limit,
    });

    return { data };
  }

  // -------------------------------------------------------
  // BAKERY RESUPPLY
  // Atomic stock deduction + history + resupply record
  // -------------------------------------------------------

  async resupply(businessId: string, id: string, body: any) {
    const {
      quantity,
      baker_id,
      baker_name,
      notes,
      performed_by_id,
      performed_by_name,
      expected_production_amount,
      actual_production_amount,
      production_unit,
      production_item_name,
    } = body;

    const amount = Number(quantity);

    if (!Number.isFinite(amount) || amount <= 0) {
      throw new BadRequestException(
        'Quantity must be a positive number',
      );
    }

    return this.prisma.$transaction(async (tx) => {
      const item = await tx.inventory.findFirst({
        where: {
          id,
          business_id: businessId,
        },
      });

      if (!item) {
        throw new NotFoundException('Inventory item not found');
      }

      // Preserve the original route's behavior:
      // stock is deducted without a sufficient-stock restriction.
      const updated = await tx.inventory.update({
        where: { id },
        data: {
          quantity: { decrement: amount },
          updated_at: new Date(),
        },
      });

      const history = await tx.inventory_history.create({
        data: {
          business_id: businessId,
          inventory_id: id,
          change_type: 'bakery_resupply',
          quantity_change: -Math.abs(amount),
          quantity_after: updated.quantity,
          notes: notes || null,
          performed_by_id: performed_by_id || null,
          performed_by_name: performed_by_name || null,
          metadata: {
            baker_id: baker_id || null,
            baker_name: baker_name || null,
            expected_production_amount:
              expected_production_amount ?? null,
            actual_production_amount:
              actual_production_amount ?? null,
            production_unit: production_unit || null,
            production_item_name: production_item_name || null,
          },
        },
      });

      const resupply = await tx.bakery_resupplies.create({
        data: {
          business_id: businessId,
          inventory_id: id,
          inventory_name: updated.name || null,
          quantity: amount,
          unit: updated.unit || null,
          baker_id: baker_id || null,
          baker_name: baker_name || null,
          notes: notes || null,
          performed_by_id: performed_by_id || null,
          performed_by_name: performed_by_name || null,
          expected_production_amount:
            expected_production_amount ?? 0,
          actual_production_amount:
            actual_production_amount ?? 0,
          production_unit: production_unit || updated.unit || null,
          production_item_name:
            production_item_name || updated.name || null,
        },
      });

      return {
        inventory: updated,
        history,
        resupply,
      };
    });
  }

  // -------------------------------------------------------
  // BULK ASSIGN STORE
  // -------------------------------------------------------

  async assignStore(businessId: string, storeId: string) {
    if (!storeId) {
      throw new BadRequestException('store_id is required');
    }

    const result = await this.prisma.inventory.updateMany({
      where: {
        business_id: businessId,
        store_id: null,
      },
      data: {
        store_id: storeId,
        updated_at: new Date(),
      },
    });

    return {
      updated: result.count,
    };
  }
}
