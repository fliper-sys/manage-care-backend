
import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { PrismaService } from '@app/common';
import { HospitalityQuotaService } from 'src/hospitality-quota/service/hospitality-quota.service';

@Injectable()
export class RestaurantService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly quotaService: HospitalityQuotaService,
  ) {}

  // Prisma 7 introspected model names are retained from your existing schema.
  // This accessor also accommodates JSON and Decimal fields whose generated
  // input types can differ between Prisma versions.
  private get db(): any {
    return this.prisma as any;
  }

  private async updateRecord(
    model: any,
    id: string,
    businessId: string,
    data: Record<string, any>,
    entityName: string,
  ) {
    const cleanData = Object.fromEntries(
      Object.entries(data).filter(([, value]) => value !== undefined),
    );

    if (Object.keys(cleanData).length === 0) {
      throw new BadRequestException({ error: 'No fields to update' });
    }

    const existing = await model.findFirst({
      where: { id, business_id: businessId },
    });

    if (!existing) {
      throw new NotFoundException({ error: `${entityName} not found` });
    }

    return model.update({
      where: { id },
      data: {
        ...cleanData,
        updated_at: new Date(),
      },
    });
  }

  private async upsertRecord(
    model: any,
    id: string | undefined,
    businessId: string,
    createData: Record<string, any>,
    updateData: Record<string, any>,
  ) {
    if (id) {
      const existing = await model.findFirst({
        where: { id, business_id: businessId },
      });

      if (existing) {
        return model.update({
          where: { id },
          data: {
            ...updateData,
            updated_at: new Date(),
          },
        });
      }
    }

    return model.create({
      data: {
        ...createData,
        ...(id ? { id } : {}),
        business_id: businessId,
      },
    });
  }

  // ============================================================
  // MENU
  // ============================================================

  async findMenu(businessId: string) {
    const data = await this.db.restaurant_menu_items.findMany({
      where: { business_id: businessId },
      orderBy: [
        { category: 'asc' },
        { name: 'asc' },
      ],
    });

    return { data };
  }

  async createMenuItem(businessId: string, body: any) {
    const {
      id,
      name,
      category,
      price,
      cost,
      description,
      available,
      preparation_time,
      image_url,
      rating,
      review_count,
      inventory_product_id,
      inventory_stock,
      options,
      ingredients,
    } = body;

    if (!name) {
      throw new BadRequestException({ error: 'name is required' });
    }

    return this.upsertRecord(
      this.db.restaurant_menu_items,
      id,
      businessId,
      {
        name,
        category: category || 'Menu',
        price: price ?? 0,
        cost: cost ?? null,
        description: description ?? null,
        available: available !== false,
        preparation_time: preparation_time || 15,
        image_url: image_url ?? null,
        rating: rating ?? null,
        review_count: review_count ?? null,
        inventory_product_id: inventory_product_id ?? null,
        inventory_stock: inventory_stock ?? null,
        options: options ?? [],
        ingredients: ingredients ?? [],
      },
      {
        name,
        category: category ?? undefined,
        price: price ?? undefined,
        cost: cost ?? undefined,
        description: description ?? undefined,
        available: available ?? undefined,
        preparation_time: preparation_time ?? undefined,
        image_url: image_url ?? undefined,
        rating: rating ?? undefined,
        review_count: review_count ?? undefined,
        inventory_product_id: inventory_product_id ?? undefined,
        inventory_stock: inventory_stock ?? undefined,
        options: options ?? undefined,
        ingredients: ingredients ?? undefined,
      },
    );
  }

  async updateMenuItem(
    businessId: string,
    id: string,
    body: any,
  ) {
    const {
      name,
      category,
      price,
      cost,
      description,
      available,
      preparation_time,
      image_url,
      rating,
      review_count,
      inventory_product_id,
      inventory_stock,
      options,
      ingredients,
    } = body;

    return this.updateRecord(
      this.db.restaurant_menu_items,
      id,
      businessId,
      {
        name,
        category,
        price,
        cost,
        description,
        available,
        preparation_time,
        image_url,
        rating,
        review_count,
        inventory_product_id,
        inventory_stock,
        options,
        ingredients,
      },
      'Menu item',
    );
  }

  async deleteMenuItem(businessId: string, id: string) {
    const existing = await this.db.restaurant_menu_items.findFirst({
      where: { id, business_id: businessId },
    });

    if (existing) {
      await this.db.restaurant_menu_items.delete({
        where: { id },
      });
    }

    return { message: 'Menu item deleted', id };
  }

  // ============================================================
  // TABLES
  // ============================================================

  async findTables(businessId: string) {
    const data = await this.db.restaurant_tables.findMany({
      where: { business_id: businessId },
      orderBy: { table_number: 'asc' },
    });

    return { data };
  }

  async createTable(businessId: string, body: any) {
    const {
      id,
      table_number,
      capacity,
      status,
      assigned_waiter_id,
      assigned_waiter_name,
      reserved_until,
    } = body;

    if (table_number === undefined || table_number === null) {
      throw new BadRequestException({ error: 'table_number is required' });
    }

    // Only enforce quota when creating a new table.
    const existing = id
      ? await this.db.restaurant_tables.findFirst({
          where: { id, business_id: businessId },
        })
      : null;

    if (!existing) {
      await this.quotaService.assertWithinQuota(
        businessId,
        'restaurant_tables',
      );
    }

    return this.upsertRecord(
      this.db.restaurant_tables,
      id,
      businessId,
      {
        table_number,
        capacity: capacity || 2,
        status: status || 'available',
        assigned_waiter_id: assigned_waiter_id ?? null,
        assigned_waiter_name: assigned_waiter_name ?? null,
        reserved_until: reserved_until ?? null,
      },
      {
        table_number,
        capacity: capacity ?? undefined,
        status: status ?? undefined,
        assigned_waiter_id: assigned_waiter_id ?? undefined,
        assigned_waiter_name: assigned_waiter_name ?? undefined,
        reserved_until: reserved_until ?? undefined,
      },
    );
  }

  async updateTable(businessId: string, id: string, body: any) {
    const {
      table_number,
      capacity,
      status,
      assigned_waiter_id,
      assigned_waiter_name,
      reserved_until,
    } = body;

    return this.updateRecord(
      this.db.restaurant_tables,
      id,
      businessId,
      {
        table_number,
        capacity,
        status,
        assigned_waiter_id,
        assigned_waiter_name,
        reserved_until,
      },
      'Table',
    );
  }

  async deleteTable(businessId: string, id: string) {
    const existing = await this.db.restaurant_tables.findFirst({
      where: { id, business_id: businessId },
    });

    if (existing) {
      await this.db.restaurant_tables.delete({
        where: { id },
      });
    }

    return { message: 'Table deleted', id };
  }

  // ============================================================
  // ORDERS
  // ============================================================

  async findOrders(businessId: string) {
    const data = await this.db.restaurant_orders.findMany({
      where: { business_id: businessId },
      orderBy: { created_at: 'desc' },
    });

    return { data };
  }

  async createOrder(businessId: string, body: any) {
    const {
      id,
      table_id,
      table_number,
      room_id,
      guest_id,
      order_target_type,
      order_target_label,
      customer_id,
      customer_name,
      customer_phone,
      customer_email,
      items,
      subtotal,
      tax,
      discount,
      total,
      status,
      payment_status,
      assigned_chef_id,
      assigned_waiter_id,
      payment_methods,
      payment_breakdown,
      notes,
      order_type,
      completed_at,
    } = body;

    const createData = {
      table_id: table_id ?? null,
      table_number: table_number ?? null,
      room_id: room_id ?? null,
      guest_id: guest_id ?? null,
      order_target_type: order_target_type ?? null,
      order_target_label: order_target_label ?? null,
      customer_id: customer_id ?? null,
      customer_name: customer_name ?? null,
      customer_phone: customer_phone ?? null,
      customer_email: customer_email ?? null,
      items: items ?? [],
      subtotal: subtotal ?? 0,
      tax: tax ?? 0,
      discount: discount ?? 0,
      total: total ?? 0,
      status: status || 'pending',
      payment_status: payment_status || 'pending',
      assigned_chef_id: assigned_chef_id ?? null,
      assigned_waiter_id: assigned_waiter_id ?? null,
      payment_methods: payment_methods ?? [],
      payment_breakdown: payment_breakdown ?? [],
      notes: notes ?? null,
      order_type: order_type || 'dine-in',
      completed_at: completed_at ?? null,
    };

    return this.upsertRecord(
      this.db.restaurant_orders,
      id,
      businessId,
      createData,
      createData,
    );
  }

  async updateOrder(businessId: string, id: string, body: any) {
    const {
      status,
      payment_status,
      assigned_chef_id,
      assigned_waiter_id,
      payment_methods,
      payment_breakdown,
      completed_at,
      notes,
    } = body;

    return this.updateRecord(
      this.db.restaurant_orders,
      id,
      businessId,
      {
        status,
        payment_status,
        assigned_chef_id,
        assigned_waiter_id,
        payment_methods,
        payment_breakdown,
        completed_at,
        notes,
      },
      'Order',
    );
  }

  // ============================================================
  // RESERVATIONS
  // ============================================================

  async findReservations(businessId: string) {
    const data = await this.db.restaurant_reservations.findMany({
      where: { business_id: businessId },
      orderBy: { reservation_date_time: 'asc' },
    });

    return { data };
  }

  async createReservation(businessId: string, body: any) {
    const {
      id,
      customer_name,
      customer_phone,
      guest_count,
      reservation_date_time,
      status,
      special_requests,
      table_id,
      table_number,
      assigned_waiter_id,
      assigned_waiter_name,
    } = body;

    if (!customer_name || !customer_phone || !reservation_date_time) {
      throw new BadRequestException({
        error: 'customer_name, customer_phone and reservation_date_time are required',
      });
    }

    const data = {
      customer_name,
      customer_phone,
      guest_count: guest_count || 1,
      reservation_date_time: new Date(reservation_date_time),
      status: status || 'pending',
      special_requests: special_requests ?? null,
      table_id: table_id ?? null,
      table_number: table_number ?? null,
      assigned_waiter_id: assigned_waiter_id ?? null,
      assigned_waiter_name: assigned_waiter_name ?? null,
    };

    return this.upsertRecord(
      this.db.restaurant_reservations,
      id,
      businessId,
      data,
      data,
    );
  }

  async updateReservation(
    businessId: string,
    id: string,
    body: any,
  ) {
    const {
      status,
      assigned_waiter_id,
      assigned_waiter_name,
      table_id,
      table_number,
    } = body;

    return this.updateRecord(
      this.db.restaurant_reservations,
      id,
      businessId,
      {
        status,
        assigned_waiter_id,
        assigned_waiter_name,
        table_id,
        table_number,
      },
      'Reservation',
    );
  }

  // ============================================================
  // STAFF
  // ============================================================

  async findStaff(businessId: string) {
    const data = await this.db.restaurant_staff.findMany({
      where: { business_id: businessId },
      orderBy: { name: 'asc' },
    });

    return { data };
  }

  async createStaff(businessId: string, body: any) {
    const {
      id,
      name,
      phone,
      role,
      active,
      sections,
      permissions,
    } = body;

    if (!name) {
      throw new BadRequestException({ error: 'name is required' });
    }

    return this.upsertRecord(
      this.db.restaurant_staff,
      id,
      businessId,
      {
        name,
        phone: phone ?? null,
        role: role || 'waiter',
        active: active !== false,
        sections: sections ?? [],
        permissions: permissions ?? [],
      },
      {
        name,
        phone: phone ?? undefined,
        role: role ?? undefined,
        active: active ?? undefined,
        sections: sections ?? undefined,
        permissions: permissions ?? undefined,
      },
    );
  }

  async updateStaff(businessId: string, id: string, body: any) {
    const {
      name,
      phone,
      role,
      active,
      sections,
      permissions,
    } = body;

    return this.updateRecord(
      this.db.restaurant_staff,
      id,
      businessId,
      {
        name,
        phone,
        role,
        active,
        sections,
        permissions,
      },
      'Staff member',
    );
  }

  async deleteStaff(businessId: string, id: string) {
    const existing = await this.db.restaurant_staff.findFirst({
      where: { id, business_id: businessId },
    });

    if (existing) {
      await this.db.restaurant_staff.delete({
        where: { id },
      });
    }

    return { message: 'Staff member deleted', id };
  }

  // ============================================================
  // WASTE
  // ============================================================

  async findWaste(businessId: string) {
    const data = await this.db.restaurant_waste.findMany({
      where: { business_id: businessId },
      orderBy: { recorded_at: 'desc' },
    });

    return { data };
  }

  async createWaste(businessId: string, body: any) {
    const {
      product_id,
      product_name,
      quantity,
      unit,
      type,
      reason,
      recorded_by_id,
      recorded_by_name,
    } = body;

    if (
      !product_id ||
      !product_name ||
      quantity === undefined ||
      !type
    ) {
      throw new BadRequestException({
        error: 'product_id, product_name, quantity and type are required',
      });
    }

    const wasteQuantity = Number(quantity);

    if (!Number.isFinite(wasteQuantity) || wasteQuantity <= 0) {
      throw new BadRequestException({
        error: 'Waste quantity must be greater than zero',
      });
    }

    return this.db.$transaction(async (tx: any) => {
      // Lock the inventory row to prevent concurrent waste deductions.
      const inventoryRows = await tx.$queryRaw`
        SELECT *
        FROM inventory
        WHERE id = ${product_id}::uuid
          AND business_id = ${businessId}::uuid
        FOR UPDATE
      `;

      if (!inventoryRows || inventoryRows.length === 0) {
        throw new NotFoundException({
          error: 'Inventory item not found',
        });
      }

      const inventoryItem = inventoryRows[0];

      const currentQuantity = Number(inventoryItem.quantity) || 0;
      const currentCost = Number(inventoryItem.cost_price) || 0;

      if (currentQuantity < wasteQuantity) {
        throw new BadRequestException({
          error: 'Not enough stock available to record this waste',
        });
      }

      const remainingQuantity = currentQuantity - wasteQuantity;
      const costImpact = currentCost * wasteQuantity;

      await tx.inventory.update({
        where: { id: product_id },
        data: {
          quantity: remainingQuantity,
          updated_at: new Date(),
        },
      });

      const waste = await tx.restaurant_waste.create({
        data: {
          business_id: businessId,
          product_id,
          product_name,
          quantity: wasteQuantity,
          unit: unit || 'unit',
          type,
          reason: reason ?? null,
          cost_impact: costImpact,
          remaining_quantity: remainingQuantity,
          recorded_by_id: recorded_by_id ?? null,
          recorded_by_name: recorded_by_name ?? null,
        },
      });

      await tx.inventory_history.create({
        data: {
          business_id: businessId,
          inventory_id: product_id,
          change_type: 'restaurant_waste',
          quantity_change: -wasteQuantity,
          quantity_after: remainingQuantity,
          notes: reason ?? null,
          performed_by_id: recorded_by_id ?? null,
          performed_by_name: recorded_by_name ?? null,
          metadata: { type },
        },
      });

      return waste;
    });
  }
}
