
import {
  BadRequestException,
  ConflictException,
  HttpException,
  HttpStatus,
  Inject,
  Injectable,
  NotFoundException,
  Optional,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '@app/common';
import { CreateBarTableDto } from '../dto/create-drink.dto';
import { SaveDrinkOrderDto } from '../dto/create-drink.dto';
import { UpdateDrinkOrderDto } from '../dto/create-drink.dto';
import { SaveBarInvoiceDto } from '../dto/create-drink.dto';

type DbRow = Record<string, any>;

interface HospitalityQuota {
  limit: number | null;
  usage: number;
  [key: string]: unknown;
}

interface HospitalityQuotaService {
  getQuota(
    businessId: string,
    resource: 'bar_tables',
  ): Promise<HospitalityQuota | null>;
}

@Injectable()
export class DrinksService {
  constructor(
    private readonly prisma: PrismaService,
    @Optional()
    @Inject('HOSPITALITY_QUOTA_SERVICE')
    private readonly quotaService?: HospitalityQuotaService,
  ) {}

  // ---------- Bar tables ----------

  async findBarTables(businessId: string) {
    const data = await this.prisma.$queryRaw<DbRow[]>`
      SELECT *
      FROM bar_tables
      WHERE business_id = ${businessId}
      ORDER BY label ASC
    `;

    return { data };
  }

  async createBarTable(
    businessId: string,
    dto: CreateBarTableDto,
  ) {
    const label = dto.label.trim();

    if (!label) {
      throw new BadRequestException({
        error: 'label is required',
      });
    }

    // Enforce quota only when this label does not already exist.
    // The upsert below preserves the original idempotent behavior.
    const existing = await this.prisma.$queryRaw<DbRow[]>`
      SELECT label
      FROM bar_tables
      WHERE business_id = ${businessId}
        AND label = ${label}
      LIMIT 1
    `;

    if (existing.length === 0) {
      if (!this.quotaService) {
        throw new Error(
          'Hospitality quota service has not been configured',
        );
      }

      const quota = await this.quotaService.getQuota(
        businessId,
        'bar_tables',
      );

      if (quota && quota.limit !== null &&
          quota.usage >= quota.limit) {
        throw new HttpException(
            {
              error: 'Hospitality quota exceeded',
              // Keep any other response fields from your existing code here.
            },
            HttpStatus.TOO_MANY_REQUESTS,
         );
      }
    }

    const rows = await this.prisma.$queryRaw<DbRow[]>`
      INSERT INTO bar_tables (business_id, label)
      VALUES (${businessId}, ${label})
      ON CONFLICT (business_id, label)
      DO UPDATE SET updated_at = NOW()
      RETURNING *
    `;

    return rows[0];
  }

  async deleteBarTable(
    businessId: string,
    label: string,
  ) {
    await this.prisma.$executeRaw`
      DELETE FROM bar_tables
      WHERE business_id = ${businessId}
        AND label = ${label}
    `;

    return {
      message: 'Bar table deleted',
      label,
    };
  }

  // ---------- Draft orders ----------

  async findOrders(businessId: string) {
    const data = await this.prisma.$queryRaw<DbRow[]>`
      SELECT *
      FROM drink_orders
      WHERE business_id = ${businessId}
      ORDER BY created_at DESC
    `;

    return { data };
  }

  async saveOrder(
    businessId: string,
    dto: SaveDrinkOrderDto,
  ) {
    const id = dto.id ?? null;
    const status = dto.status ?? 'pending';
    const lines = JSON.stringify(dto.lines ?? []);
    const total = dto.total ?? 0;

    const rows = await this.prisma.$queryRaw<DbRow[]>`
      INSERT INTO drink_orders (
        id, business_id, status, lines, total
      )
      VALUES (
        COALESCE(${id}::uuid, uuid_generate_v4()),
        ${businessId},
        ${status},
        ${lines}::jsonb,
        ${total}
      )
      ON CONFLICT (id) DO UPDATE SET
        status = EXCLUDED.status,
        lines = EXCLUDED.lines,
        total = EXCLUDED.total,
        updated_at = NOW()
      WHERE drink_orders.business_id = EXCLUDED.business_id
      RETURNING *
    `;

    if (rows.length === 0) {
      throw new ConflictException(
        'Order ID is already associated with another business',
      );
    }

    return rows[0];
  }

  async updateOrder(
    businessId: string,
    id: string,
    dto: UpdateDrinkOrderDto,
  ) {
    const assignments: Prisma.Sql[] = [];

    if (dto.status !== undefined) {
      assignments.push(Prisma.sql`status = ${dto.status}`);
    }

    if (dto.lines !== undefined) {
      const lines = JSON.stringify(dto.lines);
      assignments.push(Prisma.sql`lines = ${lines}::jsonb`);
    }

    if (dto.total !== undefined) {
      assignments.push(Prisma.sql`total = ${dto.total}`);
    }

    if (assignments.length === 0) {
      throw new BadRequestException({
        error: 'No fields to update',
      });
    }

    assignments.push(Prisma.sql`updated_at = NOW()`);

    const rows = await this.prisma.$queryRaw<DbRow[]>(
      Prisma.sql`
        UPDATE drink_orders
        SET ${Prisma.join(assignments, ', ')}
        WHERE id = ${id}::uuid
          AND business_id = ${businessId}
        RETURNING *
      `,
    );

    if (rows.length === 0) {
      throw new NotFoundException({ error: 'Order not found' });
    }

    return rows[0];
  }

  // ---------- Invoices ----------

  async findInvoices(businessId: string) {
    const data = await this.prisma.$queryRaw<DbRow[]>`
      SELECT *
      FROM bar_invoices
      WHERE business_id = ${businessId}
      ORDER BY created_at DESC
    `;

    return { data };
  }

  async saveInvoice(
    businessId: string,
    dto: SaveBarInvoiceDto,
  ) {
    const id = dto.id ?? null;

    const rows = await this.prisma.$queryRaw<DbRow[]>`
      INSERT INTO bar_invoices (
        id, business_id, invoice_number, invoice_type, status,
        customer_id, customer_name, customer_phone, customer_email,
        table_label, notes, lines, subtotal, tax, discount, total,
        converted_at, linked_sale_id, payment_method,
        worker_id, worker_name, store_id
      )
      VALUES (
        COALESCE(${id}::uuid, uuid_generate_v4()),
        ${businessId},
        ${dto.invoice_number},
        ${dto.invoice_type ?? 'invoice'},
        ${dto.status ?? 'open'},
        ${dto.customer_id ?? null}::uuid,
        ${dto.customer_name ?? null},
        ${dto.customer_phone ?? null},
        ${dto.customer_email ?? null},
        ${dto.table_label ?? null},
        ${dto.notes ?? null},
        ${JSON.stringify(dto.lines ?? [])}::jsonb,
        ${dto.subtotal ?? 0},
        ${dto.tax ?? 0},
        ${dto.discount ?? 0},
        ${dto.total ?? 0},
        ${dto.converted_at ?? null}::timestamptz,
        ${dto.linked_sale_id ?? null}::uuid,
        ${dto.payment_method ?? null},
        ${dto.worker_id ?? null}::uuid,
        ${dto.worker_name ?? null},
        ${dto.store_id ?? null}::uuid
      )
      ON CONFLICT (id) DO UPDATE SET
        invoice_type = EXCLUDED.invoice_type,
        status = EXCLUDED.status,
        customer_id = EXCLUDED.customer_id,
        customer_name = EXCLUDED.customer_name,
        customer_phone = EXCLUDED.customer_phone,
        customer_email = EXCLUDED.customer_email,
        table_label = EXCLUDED.table_label,
        notes = EXCLUDED.notes,
        lines = EXCLUDED.lines,
        subtotal = EXCLUDED.subtotal,
        tax = EXCLUDED.tax,
        discount = EXCLUDED.discount,
        total = EXCLUDED.total,
        converted_at = EXCLUDED.converted_at,
        linked_sale_id = EXCLUDED.linked_sale_id,
        payment_method = EXCLUDED.payment_method,
        worker_id = EXCLUDED.worker_id,
        worker_name = EXCLUDED.worker_name,
        store_id = EXCLUDED.store_id,
        updated_at = NOW()
      WHERE bar_invoices.business_id = EXCLUDED.business_id
      RETURNING *
    `;

    if (rows.length === 0) {
      throw new ConflictException(
        'Invoice ID is already associated with another business',
      );
    }

    return rows[0];
  }
}
