import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { PrismaService } from '@app/common';

type Db = {
  $queryRawUnsafe<T = any>(query: string, ...values: any[]): Promise<T>;
  $executeRawUnsafe(query: string, ...values: any[]): Promise<number>;
};

const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function asUuidOrNull(value: any): string | null {
  return value && UUID_RE.test(String(value))
    ? String(value)
    : null;
}

function toCamel(value: string): string {
  return value.replace(/_([a-z])/g, (_, char) => char.toUpperCase());
}

function ifPositive(method: string, amount: any) {
  const value = Number.parseFloat(amount) || 0;
  return value > 0 ? { method, amount: value } : null;
}

function numberOrExisting(
  updates: Record<string, any>,
  field: string,
  existing: Record<string, any>,
) {
  if (updates[field] === undefined) return existing[field];

  const parsed = Number.parseFloat(updates[field]);
  return Number.isFinite(parsed) ? parsed : existing[field];
}

function mergeReviewUpdates(
  existing: Record<string, any>,
  updates: Record<string, any>,
) {
  const merged = { ...existing };

  const numericFields = [
    'opening_volume',
    'closing_volume',
    'digital_volume',
    'volume_difference',
    'analog_opening_volume',
    'analog_closing_volume',
    'sold_volume',
    'cash_derived_volume',
    'expected_amount',
    'shift_opening_cash',
    'shift_close_cash',
    'shift_cash_difference',
    'today_pump_cash',
    'cash_amount',
    'pos_amount',
    'total_paid',
    'product_price',
  ];

  for (const field of numericFields) {
    merged[field] = numberOrExisting(updates, field, existing);
  }

  for (const field of [
    'product_name',
    'product_unit',
    'pump_number',
  ]) {
    if (updates[field] !== undefined) {
      merged[field] = updates[field] || existing[field];
    }
  }

  if (updates.cash_breakdown !== undefined) {
    merged.cash_breakdown = Array.isArray(updates.cash_breakdown)
      ? updates.cash_breakdown
      : existing.cash_breakdown;
  }

  const opening = Number.parseFloat(merged.opening_volume) || 0;
  const closing = Number.parseFloat(merged.closing_volume) || 0;
  const shiftOpening =
    Number.parseFloat(merged.shift_opening_cash) || 0;
  const shiftClose =
    Number.parseFloat(merged.shift_close_cash) || 0;
  const cash = Number.parseFloat(merged.cash_amount) || 0;
  const pos = Number.parseFloat(merged.pos_amount) || 0;

  merged.digital_volume = Math.max(0, closing - opening);
  merged.volume_difference = merged.digital_volume;
  merged.shift_cash_difference = shiftClose - shiftOpening;
  merged.today_pump_cash = cash;
  merged.total_paid = cash + pos;

  const productPrice =
    Number.parseFloat(merged.product_price) || 0;

  merged.sold_volume = merged.digital_volume;
  merged.cash_derived_volume =
    productPrice > 0 && merged.shift_cash_difference > 0
      ? merged.shift_cash_difference / productPrice
      : 0;

  merged.expected_amount = Number(
    (merged.digital_volume * productPrice).toFixed(2),
  );

  return merged;
}

@Injectable()
export class PumpsService {
  constructor(private readonly prisma: PrismaService) {}

  private get db(): Db {
    return this.prisma as unknown as Db;
  }

  private async query<T = any>(
    sql: string,
    ...params: any[]
  ): Promise<T[]> {
    return this.db.$queryRawUnsafe<T[]>(sql, ...params);
  }

  private async execute(
    sql: string,
    ...params: any[]
  ): Promise<number> {
    return this.db.$executeRawUnsafe(sql, ...params);
  }

  private async transaction<T>(
    callback: (tx: Db) => Promise<T>,
  ): Promise<T> {
    return this.prisma.$transaction(
      async (tx) => callback(tx as unknown as Db),
      {
        maxWait: 10000,
        timeout: 30000,
      },
    );
  }

  // ---------------------------------------------------------
  // Pumps configuration
  // ---------------------------------------------------------

  async getPumps(businessId: string, isActive?: string) {
    let sql = `
      SELECT *
      FROM pumps
      WHERE business_id = $1
    `;

    if (isActive === 'true') {
      sql += ' AND is_active = true';
    }

    sql += ' ORDER BY pump_number ASC';

    return {
      data: await this.query(sql, businessId),
    };
  }

  async createPump(businessId: string, body: any) {
    if (body.pump_number === undefined || body.pump_number === null) {
      throw new BadRequestException('pump_number is required');
    }

    const rows = await this.query(
      `INSERT INTO pumps (
        id, business_id, pump_number, product_id, product_name,
        product_unit, product_price, model, serial_number,
        manufacturer, manufacture_year
      )
      VALUES (
        COALESCE($1::uuid, uuid_generate_v4()),
        $2, $3, $4, $5, $6, $7, $8, $9, $10, $11
      )
      ON CONFLICT (id) DO UPDATE SET
        pump_number = EXCLUDED.pump_number,
        product_id = EXCLUDED.product_id,
        product_name = EXCLUDED.product_name,
        product_unit = EXCLUDED.product_unit,
        product_price = EXCLUDED.product_price,
        model = EXCLUDED.model,
        serial_number = EXCLUDED.serial_number,
        manufacturer = EXCLUDED.manufacturer,
        manufacture_year = EXCLUDED.manufacture_year,
        updated_at = NOW()
      WHERE pumps.business_id = EXCLUDED.business_id
      RETURNING *`,
      asUuidOrNull(body.id),
      businessId,
      body.pump_number,
      body.product_id || null,
      body.product_name || null,
      body.product_unit || null,
      body.product_price || 0,
      body.model || null,
      body.serial_number || null,
      body.manufacturer || null,
      body.manufacture_year || null,
    );

    if (!rows.length) {
      throw new NotFoundException(
        'Pump not found in this business',
      );
    }

    return rows[0];
  }

  async updatePump(
    businessId: string,
    id: string,
    body: Record<string, any>,
  ) {
    const allowedFields = [
      'pump_number',
      'product_id',
      'product_name',
      'product_unit',
      'product_price',
      'model',
      'serial_number',
      'manufacturer',
      'manufacture_year',
      'is_active',
    ];

    const fields: string[] = [];
    const params: any[] = [];

    for (const field of allowedFields) {
      if (body[field] !== undefined) {
        params.push(body[field]);
        fields.push(`${field} = $${params.length}`);
      }
    }

    if (!fields.length) {
      throw new BadRequestException('No fields to update');
    }

    fields.push('updated_at = NOW()');
    params.push(id, businessId);

    const rows = await this.query(
      `UPDATE pumps
       SET ${fields.join(', ')}
       WHERE id = $${params.length - 1}
         AND business_id = $${params.length}
       RETURNING *`,
      ...params,
    );

    if (!rows.length) {
      throw new NotFoundException('Pump not found');
    }

    return rows[0];
  }

  // ---------------------------------------------------------
  // Upload listing and counts
  // ---------------------------------------------------------

  async getUploads(businessId: string, filters: any) {
    const {
      pumpId,
      from,
      to,
      isDisputed,
      status,
      workerId,
      limit,
      summary,
    } = filters;

    const isSummary = summary === 'true';

    let sql = isSummary
      ? `SELECT
           (to_jsonb(p) - ARRAY[
             'shift_opening_cash_photo_url',
             'shift_close_cash_photo_url',
             'opening_photo_url',
             'closing_photo_url'
           ]) || jsonb_build_object(
             'has_edits',
             EXISTS (
               SELECT 1
               FROM pump_upload_adjustments a
               WHERE a.upload_id = p.id
                 AND (
                   a.action = 'adjusted'
                   OR a.changes <> '[]'::jsonb
                 )
             )
           ) AS upload
         FROM pump_daily_uploads p
         WHERE p.business_id = $1`
      : `SELECT
           p.*,
           EXISTS (
             SELECT 1
             FROM pump_upload_adjustments a
             WHERE a.upload_id = p.id
               AND (
                 a.action = 'adjusted'
                 OR a.changes <> '[]'::jsonb
               )
           ) AS has_edits
         FROM pump_daily_uploads p
         WHERE p.business_id = $1`;

    const params: any[] = [businessId];

    const addFilter = (column: string, value: any) => {
      if (value === undefined || value === null || value === '') {
        return;
      }

      params.push(value);
      sql += ` AND ${column} = $${params.length}`;
    };

    addFilter('pump_id', pumpId);
    addFilter('status', status);
    addFilter('worker_id', workerId);

    if (from) {
      params.push(from);
      sql += ` AND uploaded_at >= $${params.length}`;
    }

    if (to) {
      params.push(to);
      sql += ` AND uploaded_at <= $${params.length}`;
    }

    if (isDisputed === 'true') {
      sql += ' AND is_disputed = true';
    } else if (isDisputed === 'false') {
      sql += ' AND is_disputed = false';
    }

    params.push(Math.min(500, Number.parseInt(limit, 10) || 200));

    sql += ` ORDER BY uploaded_at DESC LIMIT $${params.length}`;

    const rows = await this.query(sql, ...params);

    return {
      data: isSummary
        ? rows.map((row: any) => row.upload)
        : rows,
    };
  }

  async getUploadCounts(businessId: string, workerId?: string) {
    const params: any[] = [businessId];

    let declinedWorkerClause = '';

    if (workerId) {
      params.push(workerId);
      declinedWorkerClause = ` AND worker_id = $${params.length}`;
    }

    const rows = await this.query(
      `SELECT
         COUNT(*) FILTER (
           WHERE status = 'pending_review'
         )::INTEGER AS pending_review_count,

         COUNT(*) FILTER (
           WHERE status IN ('declined', 'faulty')
           ${declinedWorkerClause}
         )::INTEGER AS declined_count,

         COUNT(*) FILTER (
           WHERE status = 'approved'
         )::INTEGER AS approved_count

       FROM pump_daily_uploads
       WHERE business_id = $1`,
      ...params,
    );

    return rows[0] || {
      pending_review_count: 0,
      declined_count: 0,
      approved_count: 0,
    };
  }

  async getLatestUpload(businessId: string, pumpId?: string) {
    if (!pumpId) {
      throw new BadRequestException('pumpId is required');
    }

    const rows = await this.query(
      `SELECT *
       FROM pump_daily_uploads
       WHERE business_id = $1
         AND pump_id = $2
         AND COALESCE(status, 'approved') = 'approved'
       ORDER BY uploaded_at DESC
       LIMIT 1`,
      businessId,
      pumpId,
    );

    return rows[0] || null;
  }

  async getUpload(businessId: string, id: string) {
    const rows = await this.query(
      `SELECT
         p.*,
         EXISTS (
           SELECT 1
           FROM pump_upload_adjustments a
           WHERE a.upload_id = p.id
             AND (
               a.action = 'adjusted'
               OR a.changes <> '[]'::jsonb
             )
         ) AS has_edits
       FROM pump_daily_uploads p
       WHERE p.id = $1
         AND p.business_id = $2`,
      id,
      businessId,
    );

    if (!rows.length) {
      throw new NotFoundException('Upload not found');
    }

    return rows[0];
  }

  // ---------------------------------------------------------
  // Create daily pump upload
  // ---------------------------------------------------------

  async createUpload(businessId: string, body: any) {
    if (!body.pump_id) {
      throw new BadRequestException('pump_id is required');
    }

    const pumpRows = await this.query(
      `SELECT
         p.id,
         p.pump_number,
         p.product_id,
         i.name AS product_name,
         i.unit AS product_unit,
         i.unit_price AS product_price
       FROM pumps p
       JOIN inventory i
         ON i.id = p.product_id
        AND i.business_id = p.business_id
       WHERE p.id = $1
         AND p.business_id = $2
         AND p.is_active = true
         AND i.is_active = true`,
      body.pump_id,
      businessId,
    );

    if (!pumpRows.length) {
      throw new NotFoundException(
        'Active pump or linked fuel product not found in this business',
      );
    }

    const pump = pumpRows[0] as any;

    const closingVolume =
      Number.parseFloat(body.closing_volume) || 0;
    const openingVolume =
      Number.parseFloat(body.opening_volume) || 0;

    if (closingVolume <= openingVolume) {
      throw new BadRequestException(
        'Closing volume must be greater than opening volume',
      );
    }

    const digitalVolume = closingVolume - openingVolume;
    const unitPrice =
      Number.parseFloat(pump.product_price) || 0;

    const expectedAmount = Number(
      (digitalVolume * unitPrice).toFixed(2),
    );

    const shiftOpeningCash =
      Number.parseFloat(body.shift_opening_cash) || 0;
    const shiftCloseCash =
      Number.parseFloat(body.shift_close_cash) || 0;

    const shiftCashDifference =
      shiftCloseCash - shiftOpeningCash;

    const cashDerivedVolume =
      unitPrice > 0
        ? Math.max(0, shiftCashDifference / unitPrice)
        : 0;

    const totalPaid = Number.parseFloat(body.total_paid) || 0;

    if (expectedAmount > 0 || totalPaid > 0) {
      const duplicates = await this.query(
        `SELECT *
         FROM pump_daily_uploads
         WHERE business_id = $1
           AND pump_id = $2
           AND uploaded_at >= NOW() - INTERVAL '2 minutes'
           AND ABS(COALESCE(expected_amount, 0) - $3) < 0.01
           AND ABS(COALESCE(total_paid, 0) - $4) < 0.01
         ORDER BY uploaded_at DESC
         LIMIT 1`,
        businessId,
        body.pump_id,
        expectedAmount,
        totalPaid,
      );

      if (duplicates.length) {
        throw new ConflictException(
          'A matching pump upload was already recorded moments ago.',
        );
      }
    }

    try {
      return await this.transaction(async (tx) => {
        const rows = await tx.$queryRawUnsafe<any[]>(
          `INSERT INTO pump_daily_uploads (
             business_id, pump_id, pump_number, product_id,
             product_name, product_unit, product_price,
             worker_id, worker_name, upload_fingerprint, sale_id,
             opening_volume, closing_volume, digital_volume,
             volume_difference, analog_opening_volume,
             analog_closing_volume, sold_volume, cash_derived_volume,
             previous_analog_closing_volume,
             previous_shift_closing_cash, previous_closing_volume,
             expected_amount, shift_opening_cash, shift_close_cash,
             shift_cash_difference, today_pump_cash, cash_amount,
             pos_amount, total_paid, cash_breakdown,
             discrepancy_notes, discrepancy_summary,
             shift_opening_cash_photo_url,
             shift_close_cash_photo_url, opening_photo_url,
             closing_photo_url, uploaded_at, status, submitted_at,
             submitted_by, submitted_by_name,
             resubmitted_from_upload_id
           ) VALUES (
             $1, $2, $3, $4, $5, $6, $7,
             $8, $9, $10, $11,
             $12, $13, $14, $15, $16,
             $17, $18, $19, $20,
             $21, $22, $23, $24,
             $25, $26, $27, $28, $29, $30,
             COALESCE($31::jsonb, '[]'::jsonb),
             COALESCE($32::jsonb, '[]'::jsonb),
             $33, $34, $35, $36, $37,
             COALESCE($38::timestamptz, NOW()),
             COALESCE($39, 'pending_review'),
             COALESCE($38::timestamptz, NOW()),
             $40, $41, $42
           )
           RETURNING *`,
          businessId,
          pump.id,
          pump.pump_number,
          pump.product_id,
          pump.product_name,
          pump.product_unit,
          pump.product_price,
          asUuidOrNull(body.worker_id),
          body.worker_name || null,
          body.upload_fingerprint || null,
          asUuidOrNull(body.sale_id),
          openingVolume,
          closingVolume,
          digitalVolume,
          digitalVolume,
          body.analog_opening_volume || 0,
          body.analog_closing_volume || 0,
          digitalVolume,
          cashDerivedVolume,
          body.previous_analog_closing_volume ?? null,
          body.previous_shift_closing_cash ?? null,
          body.previous_closing_volume ?? null,
          expectedAmount,
          shiftOpeningCash,
          shiftCloseCash,
          shiftCashDifference,
          body.today_pump_cash || 0,
          body.cash_amount || 0,
          body.pos_amount || 0,
          body.total_paid || 0,
          body.cash_breakdown
            ? JSON.stringify(body.cash_breakdown)
            : null,
          body.discrepancy_notes
            ? JSON.stringify(body.discrepancy_notes)
            : null,
          body.discrepancy_summary || null,
          body.shift_opening_cash_photo_url || null,
          body.shift_close_cash_photo_url || null,
          body.opening_photo_url || null,
          body.closing_photo_url || null,
          body.submitted_at || null,
          body.status || 'pending_review',
          asUuidOrNull(body.submitted_by || body.worker_id),
          body.submitted_by_name || body.worker_name || null,
          asUuidOrNull(body.resubmitted_from_upload_id),
        );

        if (asUuidOrNull(body.resubmitted_from_upload_id)) {
          await tx.$executeRawUnsafe(
            `UPDATE pump_daily_uploads
             SET status = 'resubmitted',
                 updated_at = NOW()
             WHERE id = $1
               AND business_id = $2
               AND status IN ('declined', 'faulty')`,
            body.resubmitted_from_upload_id,
            businessId,
          );
        }

        return rows[0];
      });
    } catch (error: any) {
      if (error?.code === '23505' || error?.code === 'P2002') {
        throw new ConflictException(
          'This upload has already been submitted (duplicate detected).',
        );
      }

      throw error;
    }
  }

    // ---------------------------------------------------------
  // Approve / review upload
  // ---------------------------------------------------------

  async reviewUpload(
    businessId: string,
    id: string,
    body: any,
  ) {
    return this.transaction(async (tx) => {
      const existingRows = await tx.$queryRawUnsafe<any[]>(
        `SELECT *
         FROM pump_daily_uploads
         WHERE id = $1
           AND business_id = $2
         FOR UPDATE`,
        id,
        businessId,
      );

      if (!existingRows.length) {
        throw new NotFoundException('Upload not found');
      }

      const existing = existingRows[0];

      if (
        existing.status === 'approved' ||
        existing.approved_sale_id
      ) {
        throw new ConflictException('Upload already approved');
      }

      const merged = mergeReviewUpdates(
        existing,
        body.updates || {},
      );

      const reviewChanges: any[] = [];

      for (const field of [
        'opening_volume',
        'closing_volume',
        'analog_opening_volume',
        'analog_closing_volume',
        'shift_opening_cash',
        'shift_close_cash',
        'cash_amount',
        'pos_amount',
        'total_paid',
        'product_price',
      ]) {
        const before = Number.parseFloat(existing[field]) || 0;
        const after = Number.parseFloat(merged[field]) || 0;

        if (Math.abs(before - after) >= 0.001) {
          reviewChanges.push({
            field: toCamel(field),
            oldValue: before,
            newValue: after,
          });
        }
      }

      for (const field of [
        'pump_number',
        'product_name',
        'product_unit',
      ]) {
        if (existing[field] !== merged[field]) {
          reviewChanges.push({
            field: toCamel(field),
            oldValue: existing[field],
            newValue: merged[field],
          });
        }
      }

      if (
        JSON.stringify(existing.cash_breakdown || []) !==
        JSON.stringify(merged.cash_breakdown || [])
      ) {
        reviewChanges.push({
          field: 'cashBreakdown',
          oldValue: existing.cash_breakdown || [],
          newValue: merged.cash_breakdown || [],
        });
      }

      const productPrice =
        Number.parseFloat(merged.product_price) || 0;
      const soldVolume =
        Math.max(0, Number.parseFloat(merged.digital_volume) || 0);
      const totalPaid =
        Number.parseFloat(merged.total_paid) || 0;
      const cashAmount =
        Number.parseFloat(merged.cash_amount) || 0;
      const posAmount =
        Number.parseFloat(merged.pos_amount) || 0;

      if (!merged.product_id) {
        throw new BadRequestException(
          'Upload is not linked to a fuel product',
        );
      }

      if (soldVolume <= 0 || totalPaid <= 0) {
        throw new BadRequestException(
          'Approved upload needs sold volume and payment amount',
        );
      }

      const paymentMethod =
        cashAmount > 0 && posAmount > 0
          ? 'mixed'
          : posAmount > 0
            ? 'pos'
            : 'cash';

      const paymentBreakdown = [
        ifPositive('cash', cashAmount),
        ifPositive('pos', posAmount),
      ].filter(Boolean);

      const saleRows = await tx.$queryRawUnsafe<any[]>(
        `INSERT INTO sales (
           business_id, worker_id, worker_name, total_amount,
           discount_amount, tax_amount, final_amount,
           payment_method, payment_breakdown, status, notes,
           created_by, sale_type, created_at
         )
         VALUES (
           $1, $2, $3, $4, 0, 0, $4, $5, $6::jsonb,
           'completed', $7, $8, 'fuel',
           COALESCE($9::timestamptz, NOW())
         )
         RETURNING *`,
        businessId,
        merged.worker_id || null,
        merged.worker_name || null,
        totalPaid,
        paymentMethod,
        JSON.stringify(paymentBreakdown),
        `Approved pump upload ${id}`,
        asUuidOrNull(body.reviewed_by) ||
          asUuidOrNull(merged.worker_id),
        existing.submitted_at || existing.uploaded_at || null,
      );

      const sale = saleRows[0];

      await tx.$executeRawUnsafe(
        `INSERT INTO sale_items (
           sale_id, product_id, product_name, quantity,
           unit_price, discount, total, pricing_mode,
           inventory_unit, sale_unit, sale_unit_multiplier
         )
         VALUES (
           $1, $2, $3, $4, $5, 0, $6,
           'retail', $7, $7, 1
         )`,
        sale.id,
        merged.product_id,
        merged.product_name || 'Fuel',
        soldVolume,
        merged.product_price || 0,
        totalPaid,
        merged.product_unit || null,
      );

      // The existing sale_items database trigger handles stock deduction.

      await tx.$executeRawUnsafe(
        `INSERT INTO petroleum_cash_entries (
           business_id, source_type, upload_id, sale_id,
           worker_id, worker_name, pump_id, pump_number,
           product_name, cash_amount, pos_amount, total_amount,
           cash_breakdown, entry_date, entry_time, note,
           created_by, created_by_name
         )
         VALUES (
           $1, 'pump_upload', $2, $3, $4, $5, $6, $7,
           $8, $9, $10, $11, COALESCE($12::jsonb, '[]'::jsonb),
           CURRENT_DATE, CURRENT_TIME, $13, $14, $15
         )`,
        businessId,
        id,
        sale.id,
        merged.worker_id || null,
        merged.worker_name || null,
        merged.pump_id || null,
        merged.pump_number || null,
        merged.product_name || null,
        cashAmount,
        posAmount,
        totalPaid,
        JSON.stringify(merged.cash_breakdown || []),
        body.note || null,
        asUuidOrNull(body.reviewed_by),
        body.reviewed_by_name || null,
      );

      const uploadRows = await tx.$queryRawUnsafe<any[]>(
        `UPDATE pump_daily_uploads SET
           pump_number = $1,
           product_name = $2,
           product_unit = $3,
           product_price = $4,
           opening_volume = $5,
           closing_volume = $6,
           digital_volume = $7,
           volume_difference = $7,
           analog_opening_volume = $8,
           analog_closing_volume = $9,
           sold_volume = $10,
           cash_derived_volume = $10,
           expected_amount = $11,
           shift_opening_cash = $12,
           shift_close_cash = $13,
           shift_cash_difference = $14,
           today_pump_cash = $15,
           cash_amount = $15,
           pos_amount = $16,
           total_paid = $17,
           cash_breakdown = COALESCE($18::jsonb, '[]'::jsonb),
           status = 'approved',
           reviewed_at = NOW(),
           reviewed_by = $19,
           reviewed_by_name = $20,
           review_note = $21,
           approved_sale_id = $22,
           sale_id = $22,
           approved_stock_deduction_applied = true,
           is_disputed = false,
           updated_at = NOW()
         WHERE id = $23
           AND business_id = $24
         RETURNING *`,
        merged.pump_number || null,
        merged.product_name || null,
        merged.product_unit || null,
        productPrice,
        merged.opening_volume || 0,
        merged.closing_volume || 0,
        merged.digital_volume || 0,
        merged.analog_opening_volume || 0,
        merged.analog_closing_volume || 0,
        soldVolume,
        merged.expected_amount,
        merged.shift_opening_cash || 0,
        merged.shift_close_cash || 0,
        merged.shift_cash_difference || 0,
        cashAmount,
        posAmount,
        totalPaid,
        JSON.stringify(merged.cash_breakdown || []),
        asUuidOrNull(body.reviewed_by),
        body.reviewed_by_name || null,
        body.note || null,
        sale.id,
        id,
        businessId,
      );

      await tx.$executeRawUnsafe(
        `INSERT INTO pump_upload_adjustments (
           business_id, upload_id, pump_id, pump_number,
           product_name, uploaded_at, action, changes, note,
           adjusted_by, adjusted_by_name
         )
         VALUES (
           $1, $2, $3, $4, $5, $6, 'approved',
           $7::jsonb, $8, $9, $10
         )`,
        businessId,
        id,
        merged.pump_id,
        merged.pump_number,
        merged.product_name,
        merged.uploaded_at,
        JSON.stringify(reviewChanges),
        body.note || null,
        asUuidOrNull(body.reviewed_by),
        body.reviewed_by_name || null,
      );

      return {
        ...uploadRows[0],
        approvedSale: sale,
      };
    });
  }

  // ---------------------------------------------------------
  // Decline / mark faulty
  // ---------------------------------------------------------

  async declineUpload(
    businessId: string,
    id: string,
    body: any,
  ) {
    return this.transaction(async (tx) => {
      const nextStatus =
        body.status === 'faulty' ? 'faulty' : 'declined';

      const rows = await tx.$queryRawUnsafe<any[]>(
        `UPDATE pump_daily_uploads SET
           status = $1,
           reviewed_at = NOW(),
           reviewed_by = $2,
           reviewed_by_name = $3,
           review_note = $4,
           decline_reason = $5,
           is_disputed = false,
           updated_at = NOW()
         WHERE id = $6
           AND business_id = $7
           AND status <> 'approved'
         RETURNING *`,
        nextStatus,
        asUuidOrNull(body.reviewed_by),
        body.reviewed_by_name || null,
        body.note || null,
        body.reason || body.note || null,
        id,
        businessId,
      );

      if (!rows.length) {
        throw new NotFoundException(
          'Upload not found or already approved',
        );
      }

      const upload = rows[0];

      await tx.$executeRawUnsafe(
        `INSERT INTO pump_upload_adjustments (
           business_id, upload_id, pump_id, pump_number,
           product_name, uploaded_at, action, changes, note,
           adjusted_by, adjusted_by_name
         )
         VALUES (
           $1, $2, $3, $4, $5, $6, $7,
           '[]'::jsonb, $8, $9, $10
         )`,
        businessId,
        id,
        upload.pump_id,
        upload.pump_number,
        upload.product_name,
        upload.uploaded_at,
        nextStatus,
        body.reason || body.note || null,
        asUuidOrNull(body.reviewed_by),
        body.reviewed_by_name || null,
      );

      return upload;
    });
  }

  // ---------------------------------------------------------
  // Dispute upload
  // ---------------------------------------------------------

  async disputeUpload(
    businessId: string,
    id: string,
    body: any,
  ) {
    return this.transaction(async (tx) => {
      const rows = await tx.$queryRawUnsafe<any[]>(
        `UPDATE pump_daily_uploads SET
           is_disputed = true,
           disputed_at = NOW(),
           disputed_by = $1,
           disputed_by_name = $2,
           dispute_reason = $3,
           updated_at = NOW()
         WHERE id = $4
           AND business_id = $5
         RETURNING *`,
        body.disputed_by || null,
        body.disputed_by_name || null,
        body.dispute_reason || null,
        id,
        businessId,
      );

      if (!rows.length) {
        throw new NotFoundException('Upload not found');
      }

      const upload = rows[0];

      await tx.$executeRawUnsafe(
        `INSERT INTO pump_upload_adjustments (
           business_id, upload_id, pump_id, pump_number,
           product_name, uploaded_at, action, changes, note,
           adjusted_by, adjusted_by_name
         )
         VALUES (
           $1, $2, $3, $4, $5, $6,
           'disputed', '[]'::jsonb, $7, $8, $9
         )`,
        businessId,
        id,
        upload.pump_id,
        upload.pump_number,
        upload.product_name,
        upload.uploaded_at,
        body.dispute_reason || null,
        body.disputed_by || null,
        body.disputed_by_name || null,
      );

      return upload;
    });
  }

  // ---------------------------------------------------------
  // Manual adjustment
  // ---------------------------------------------------------

  async adjustUpload(
    businessId: string,
    id: string,
    body: any,
  ) {
    const editable = [
      'shift_opening_cash',
      'shift_close_cash',
      'opening_volume',
      'closing_volume',
      'analog_opening_volume',
      'analog_closing_volume',
      'sold_volume',
      'cash_amount',
      'pos_amount',
    ];

    if (
      !body.updates ||
      typeof body.updates !== 'object' ||
      Array.isArray(body.updates) ||
      Object.keys(body.updates).length === 0
    ) {
      throw new BadRequestException(
        'updates must be a non-empty object',
      );
    }

    return this.transaction(async (tx) => {
      const existingRows = await tx.$queryRawUnsafe<any[]>(
        `SELECT *
         FROM pump_daily_uploads
         WHERE id = $1
           AND business_id = $2
         FOR UPDATE`,
        id,
        businessId,
      );

      if (!existingRows.length) {
        throw new NotFoundException('Upload not found');
      }

      const existing = existingRows[0];
      const merged = { ...existing };
      const changes: any[] = [];

      for (const field of editable) {
        if (body.updates[field] === undefined) continue;

        const oldValue =
          Number.parseFloat(existing[field]) || 0;
        const newValue =
          Number.parseFloat(body.updates[field]) || 0;

        if (oldValue === newValue) continue;

        changes.push({
          field: toCamel(field),
          oldValue,
          newValue,
        });

        merged[field] = newValue;
      }

      const digitalVolume =
        Number.parseFloat(merged.closing_volume) -
        Number.parseFloat(merged.opening_volume);

      if (digitalVolume <= 0) {
        throw new BadRequestException(
          'Closing volume must be greater than opening volume',
        );
      }

      const shiftCashDifference =
        Number.parseFloat(merged.shift_close_cash) -
        Number.parseFloat(merged.shift_opening_cash);

      const expectedAmount = Math.max(
        0,
        Math.round(shiftCashDifference * 100) / 100,
      );

      const totalPaid =
        Number.parseFloat(merged.cash_amount) +
        Number.parseFloat(merged.pos_amount);

      const productPrice =
        Number.parseFloat(merged.product_price) || 0;

      const soldVolume =
        productPrice > 0
          ? Math.max(0, shiftCashDifference) / productPrice
          : 0;

      const rows = await tx.$queryRawUnsafe<any[]>(
        `UPDATE pump_daily_uploads SET
           shift_opening_cash = $1,
           shift_close_cash = $2,
           opening_volume = $3,
           closing_volume = $4,
           analog_opening_volume = $5,
           analog_closing_volume = $6,
           sold_volume = $7,
           cash_amount = $8,
           pos_amount = $9,
           digital_volume = $10,
           volume_difference = $10,
           shift_cash_difference = $11,
           expected_amount = $12,
           cash_derived_volume = $7,
           today_pump_cash = $8,
           total_paid = $13,
           updated_at = NOW()
         WHERE id = $14
           AND business_id = $15
         RETURNING *`,
        merged.shift_opening_cash,
        merged.shift_close_cash,
        merged.opening_volume,
        merged.closing_volume,
        merged.analog_opening_volume,
        merged.analog_closing_volume,
        soldVolume,
        merged.cash_amount,
        merged.pos_amount,
        digitalVolume,
        shiftCashDifference,
        expectedAmount,
        totalPaid,
        id,
        businessId,
      );

      const upload = rows[0];

      await tx.$executeRawUnsafe(
        `INSERT INTO pump_upload_adjustments (
           business_id, upload_id, pump_id, pump_number,
           product_name, uploaded_at, action, changes, note,
           adjusted_by, adjusted_by_name
         )
         VALUES (
           $1, $2, $3, $4, $5, $6, 'adjusted',
           $7::jsonb, $8, $9, $10
         )`,
        businessId,
        id,
        upload.pump_id,
        upload.pump_number,
        upload.product_name,
        upload.uploaded_at,
        JSON.stringify(changes),
        body.note || null,
        body.adjusted_by || null,
        body.adjusted_by_name || null,
      );

      return upload;
    });
  }

  // ---------------------------------------------------------
  // Resolve dispute
  // ---------------------------------------------------------

  async resolveDispute(
    businessId: string,
    id: string,
    body: any,
  ) {
    return this.transaction(async (tx) => {
      const rows = await tx.$queryRawUnsafe<any[]>(
        `UPDATE pump_daily_uploads SET
           is_disputed = false,
           dispute_resolved_at = NOW(),
           dispute_resolved_by = $1,
           dispute_resolved_by_name = $2,
           updated_at = NOW()
         WHERE id = $3
           AND business_id = $4
         RETURNING *`,
        body.resolved_by || null,
        body.resolved_by_name || null,
        id,
        businessId,
      );

      if (!rows.length) {
        throw new NotFoundException('Upload not found');
      }

      const upload = rows[0];

      await tx.$executeRawUnsafe(
        `INSERT INTO pump_upload_adjustments (
           business_id, upload_id, pump_id, pump_number,
           product_name, uploaded_at, action, changes, note,
           adjusted_by, adjusted_by_name
         )
         VALUES (
           $1, $2, $3, $4, $5, $6,
           'resolved', '[]'::jsonb, $7, $8, $9
         )`,
        businessId,
        id,
        upload.pump_id,
        upload.pump_number,
        upload.product_name,
        upload.uploaded_at,
        body.note || null,
        body.resolved_by || null,
        body.resolved_by_name || null,
      );

      return upload;
    });
  }

  // ---------------------------------------------------------
  // Delete upload (business owner only)
  // ---------------------------------------------------------

  async deleteUpload(businessId: string, id: string) {
    return this.transaction(async (tx) => {
      const rows = await tx.$queryRawUnsafe<any[]>(
        `DELETE FROM pump_daily_uploads
         WHERE id = $1
           AND business_id = $2
         RETURNING
           id,
           product_id,
           sold_volume,
           approved_stock_deduction_applied`,
        id,
        businessId,
      );

      if (!rows.length) {
        throw new NotFoundException('Upload not found');
      }

      const deleted = rows[0];
      const soldVolume =
        Number.parseFloat(deleted.sold_volume) || 0;

      if (
        deleted.approved_stock_deduction_applied &&
        deleted.product_id &&
        soldVolume > 0
      ) {
        await tx.$executeRawUnsafe(
          `UPDATE inventory
           SET quantity = quantity + $1,
               updated_at = NOW()
           WHERE id = $2
             AND business_id = $3`,
          soldVolume,
          deleted.product_id,
          businessId,
        );
      }

      return {
        message: 'Upload deleted',
        id,
      };
    });
  }

    // ---------------------------------------------------------
  // Bank deposits
  // ---------------------------------------------------------

  async getBankDeposits(businessId: string, limit?: string) {
    const rows = await this.query(
      `SELECT *
       FROM petroleum_bank_deposits
       WHERE business_id = $1
       ORDER BY deposit_date DESC,
                deposit_time DESC,
                created_at DESC
       LIMIT $2`,
      businessId,
      Math.min(500, Number.parseInt(limit || '', 10) || 100),
    );

    return { data: rows };
  }

  async createBankDeposit(businessId: string, body: any) {
    if (!body.depositor_name || !body.amount || !body.bank_name) {
      throw new BadRequestException(
        'depositor_name, amount and bank_name are required',
      );
    }

    const rows = await this.query(
      `INSERT INTO petroleum_bank_deposits (
         business_id, depositor_name, deposit_date, deposit_time,
         amount, deposited_cash_entry, balance_cash_at_hand,
         bank_name, account_number, account_name, receipt_url,
         recorded_by, recorded_by_name, submitted_at
       )
       VALUES (
         $1, $2,
         COALESCE($3::date, CURRENT_DATE),
         COALESCE($4::time, CURRENT_TIME),
         $5, $6,
         COALESCE(
           $7,
           (
             COALESCE((
               SELECT SUM(cash_amount)
               FROM petroleum_cash_entries
               WHERE business_id = $1
             ), 0)
             - COALESCE((
               SELECT SUM(amount)
               FROM petroleum_bank_deposits
               WHERE business_id = $1
             ), 0)
             - COALESCE((
               SELECT SUM(amount)
               FROM petroleum_admin_cash_submissions
               WHERE business_id = $1
             ), 0)
             - $6
           )
         ),
         $8, $9, $10, $11, $12, $13, NOW()
       )
       RETURNING *`,
      businessId,
      body.depositor_name,
      body.deposit_date || null,
      body.deposit_time || null,
      body.amount || 0,
      body.deposited_cash_entry || body.amount || 0,
      body.balance_cash_at_hand ?? null,
      body.bank_name,
      body.account_number || null,
      body.account_name || null,
      body.receipt_url || null,
      asUuidOrNull(body.recorded_by),
      body.recorded_by_name || null,
    );

    return rows[0];
  }

  // ---------------------------------------------------------
  // Petroleum cash entries
  // ---------------------------------------------------------

  async getCashEntries(businessId: string, filters: any) {
    const {
      sourceType,
      workerId,
      pumpId,
      from,
      to,
      limit,
    } = filters;

    let sql = `
      SELECT *
      FROM petroleum_cash_entries
      WHERE business_id = $1
    `;

    const params: any[] = [businessId];

    const addFilter = (column: string, value: any) => {
      if (value === undefined || value === null || value === '') {
        return;
      }

      params.push(value);
      sql += ` AND ${column} = $${params.length}`;
    };

    addFilter('source_type', sourceType);
    addFilter('worker_id', workerId);
    addFilter('pump_id', pumpId);

    if (from) {
      params.push(from);
      sql += ` AND created_at >= $${params.length}`;
    }

    if (to) {
      params.push(to);
      sql += ` AND created_at <= $${params.length}`;
    }

    params.push(Math.min(500, Number.parseInt(limit, 10) || 200));

    sql += `
      ORDER BY created_at DESC
      LIMIT $${params.length}
    `;

    return {
      data: await this.query(sql, ...params),
    };
  }

  // ---------------------------------------------------------
  // Cash summary
  // ---------------------------------------------------------

  async getCashSummary(businessId: string) {
    const [incomeRows, depositRows, adminRows, expenseRows, correctionRows] =
      await Promise.all([
        this.query(
          `SELECT
             COALESCE(SUM(cash_amount), 0)::DECIMAL(12,2)
               AS cash_income,
             COALESCE(SUM(pos_amount), 0)::DECIMAL(12,2)
               AS pos_income,
             COALESCE(SUM(total_amount), 0)::DECIMAL(12,2)
               AS total_income
           FROM petroleum_cash_entries
           WHERE business_id = $1`,
          businessId,
        ),

        this.query(
          `SELECT
             COALESCE(SUM(amount), 0)::DECIMAL(12,2)
               AS total_bank_deposits
           FROM petroleum_bank_deposits
           WHERE business_id = $1`,
          businessId,
        ),

        this.query(
          `SELECT
             COALESCE(SUM(amount), 0)::DECIMAL(12,2)
               AS total_admin_submissions
           FROM petroleum_admin_cash_submissions
           WHERE business_id = $1`,
          businessId,
        ),

        this.query(
          `SELECT
             COALESCE(SUM(amount), 0)::DECIMAL(12,2)
               AS cash_expenses
           FROM expenses
           WHERE business_id = $1
             AND COALESCE(payment_method, 'cash') = 'cash'`,
          businessId,
        ),

        this.query(
          `SELECT *
           FROM petroleum_cash_total_corrections
           WHERE business_id = $1
           LIMIT 1`,
          businessId,
        ),
      ]);

    const row: any = {
      ...(incomeRows[0] || {}),
      ...(depositRows[0] || {}),
      ...(adminRows[0] || {}),
    };

    const cashIncome =
      Number.parseFloat(row.cash_income) || 0;
    const posIncome =
      Number.parseFloat(row.pos_income) || 0;
    const bankDeposits =
      Number.parseFloat(row.total_bank_deposits) || 0;
    const adminSubmissions =
      Number.parseFloat(row.total_admin_submissions) || 0;
    const cashExpenses =
      Number.parseFloat(expenseRows[0]?.cash_expenses) || 0;

    row.cash_expenses = cashExpenses;

    row.balance_cash_at_hand =
      cashIncome -
      bankDeposits -
      adminSubmissions -
      cashExpenses;

    if (correctionRows.length) {
      const saved = correctionRows[0] as any;

      const correctedCash =
        Number.parseFloat(saved.cash_income) || 0;
      const correctedPos =
        Number.parseFloat(saved.pos_income) || 0;
      const correctedDeposits =
        Number.parseFloat(saved.total_bank_deposits) || 0;
      const correctedAdmin =
        Number.parseFloat(saved.total_admin_submissions) || 0;

      row.cash_income =
        correctedCash +
        cashIncome -
        (Number.parseFloat(saved.base_cash_income) || 0);

      row.pos_income =
        correctedPos +
        posIncome -
        (Number.parseFloat(saved.base_pos_income) || 0);

      row.total_bank_deposits =
        correctedDeposits +
        bankDeposits -
        (Number.parseFloat(saved.base_total_bank_deposits) || 0);

      row.total_admin_submissions =
        correctedAdmin +
        adminSubmissions -
        (Number.parseFloat(saved.base_total_admin_submissions) || 0);

      const baseCashExpenses =
        Number.parseFloat(saved.base_cash_expenses) || 0;

      const cashDelta =
        cashIncome -
        (Number.parseFloat(saved.base_cash_income) || 0) -
        (
          bankDeposits -
          (Number.parseFloat(saved.base_total_bank_deposits) || 0)
        ) -
        (
          adminSubmissions -
          (Number.parseFloat(saved.base_total_admin_submissions) || 0)
        ) -
        (cashExpenses - baseCashExpenses);

      row.balance_cash_at_hand =
        (Number.parseFloat(saved.balance_cash_at_hand) || 0) +
        cashDelta;

      row.correction_note = saved.note;
      row.corrected_by_name = saved.corrected_by_name;
      row.corrected_at = saved.corrected_at;
    }

    return row;
  }

  // ---------------------------------------------------------
  // Correct cash summary
  // ---------------------------------------------------------

  async correctCashSummary(
    businessId: string,
    body: any,
  ) {
    const fields = [
      'cash_income',
      'pos_income',
      'total_bank_deposits',
      'total_admin_submissions',
      'balance_cash_at_hand',
    ];

    const values = fields.map((field) => {
      const value = Number.parseFloat(body[field]);
      return Number.isFinite(value) ? value : null;
    });

    if (values.some((value) => value === null)) {
      throw new BadRequestException(
        'All cash total corrections must be valid numbers',
      );
    }

    const [rawRows, expenseRows, currentRows] = await Promise.all([
      this.query(
        `SELECT
           COALESCE((
             SELECT SUM(cash_amount)
             FROM petroleum_cash_entries
             WHERE business_id = $1
           ), 0)::DECIMAL(12,2) AS cash_income,

           COALESCE((
             SELECT SUM(pos_amount)
             FROM petroleum_cash_entries
             WHERE business_id = $1
           ), 0)::DECIMAL(12,2) AS pos_income,

           COALESCE((
             SELECT SUM(amount)
             FROM petroleum_bank_deposits
             WHERE business_id = $1
           ), 0)::DECIMAL(12,2) AS total_bank_deposits,

           COALESCE((
             SELECT SUM(amount)
             FROM petroleum_admin_cash_submissions
             WHERE business_id = $1
           ), 0)::DECIMAL(12,2) AS total_admin_submissions`,
        businessId,
      ),

      this.query(
        `SELECT
           COALESCE(SUM(amount), 0)::DECIMAL(12,2)
             AS cash_expenses
         FROM expenses
         WHERE business_id = $1
           AND COALESCE(payment_method, 'cash') = 'cash'`,
        businessId,
      ),

      this.query(
        `SELECT *
         FROM petroleum_cash_total_corrections
         WHERE business_id = $1
         LIMIT 1`,
        businessId,
      ),
    ]);

    const raw: any = rawRows[0] || {};
    const previous: any = currentRows[0] || {};
    const cashExpenses =
      Number.parseFloat(expenseRows[0]?.cash_expenses) || 0;

    return this.transaction(async (tx) => {
      await tx.$executeRawUnsafe(
        `INSERT INTO petroleum_cash_total_correction_log (
           business_id,
           cash_income_before, cash_income_after,
           pos_income_before, pos_income_after,
           total_bank_deposits_before, total_bank_deposits_after,
           total_admin_submissions_before, total_admin_submissions_after,
           balance_cash_at_hand_before, balance_cash_at_hand_after,
           note, corrected_by, corrected_by_name
         )
         VALUES (
           $1, $2, $3, $4, $5, $6, $7,
           $8, $9, $10, $11, $12, $13, $14
         )`,
        businessId,
        previous.cash_income || 0,
        values[0],
        previous.pos_income || 0,
        values[1],
        previous.total_bank_deposits || 0,
        values[2],
        previous.total_admin_submissions || 0,
        values[3],
        previous.balance_cash_at_hand || 0,
        values[4],
        body.note || null,
        asUuidOrNull(body.corrected_by),
        body.corrected_by_name || null,
      );

      const rows = await tx.$queryRawUnsafe<any[]>(
        `INSERT INTO petroleum_cash_total_corrections (
           business_id,
           cash_income,
           pos_income,
           total_bank_deposits,
           total_admin_submissions,
           balance_cash_at_hand,
           note,
           corrected_by,
           corrected_by_name,
           base_cash_income,
           base_pos_income,
           base_total_bank_deposits,
           base_total_admin_submissions,
           base_cash_expenses
         )
         VALUES (
           $1, $2, $3, $4, $5, $6, $7,
           $8, $9, $10, $11, $12, $13, $14
         )
         ON CONFLICT (business_id) DO UPDATE SET
           cash_income = EXCLUDED.cash_income,
           pos_income = EXCLUDED.pos_income,
           total_bank_deposits = EXCLUDED.total_bank_deposits,
           total_admin_submissions = EXCLUDED.total_admin_submissions,
           balance_cash_at_hand = EXCLUDED.balance_cash_at_hand,
           note = EXCLUDED.note,
           corrected_by = EXCLUDED.corrected_by,
           corrected_by_name = EXCLUDED.corrected_by_name,
           base_cash_income = EXCLUDED.base_cash_income,
           base_pos_income = EXCLUDED.base_pos_income,
           base_total_bank_deposits = EXCLUDED.base_total_bank_deposits,
           base_total_admin_submissions = EXCLUDED.base_total_admin_submissions,
           base_cash_expenses = EXCLUDED.base_cash_expenses,
           corrected_at = NOW()
         RETURNING *`,
        businessId,
        ...values,
        body.note || null,
        asUuidOrNull(body.corrected_by),
        body.corrected_by_name || null,
        raw.cash_income || 0,
        raw.pos_income || 0,
        raw.total_bank_deposits || 0,
        raw.total_admin_submissions || 0,
        cashExpenses,
      );

      return rows[0];
    });
  }

  async getCashCorrectionLog(businessId: string) {
    return {
      data: await this.query(
        `SELECT *
         FROM petroleum_cash_total_correction_log
         WHERE business_id = $1
         ORDER BY corrected_at DESC
         LIMIT 200`,
        businessId,
      ),
    };
  }

  // ---------------------------------------------------------
  // Admin cash submissions
  // ---------------------------------------------------------

  async getAdminCashSubmissions(
    businessId: string,
    limit?: string,
  ) {
    return {
      data: await this.query(
        `SELECT *
         FROM petroleum_admin_cash_submissions
         WHERE business_id = $1
         ORDER BY submission_date DESC,
                  submission_time DESC,
                  created_at DESC
         LIMIT $2`,
        businessId,
        Math.min(500, Number.parseInt(limit || '', 10) || 100),
      ),
    };
  }

  async createAdminCashSubmission(
    businessId: string,
    body: any,
  ) {
    const amount = Number(body.amount);

    if (!body.receiver_name || !Number.isFinite(amount) || amount <= 0) {
      throw new BadRequestException(
        'receiver_name is required and amount must be a positive number',
      );
    }

    const rows = await this.query(
      `INSERT INTO petroleum_admin_cash_submissions (
         business_id, submitted_by, submitted_by_name,
         receiver_name, amount, balance_cash_at_hand,
         submission_date, submission_time, note
       )
       VALUES (
         $1, $2, $3, $4, $5,
         COALESCE((
           SELECT SUM(cash_amount)
           FROM petroleum_cash_entries
           WHERE business_id = $1
         ), 0)
         - COALESCE((
           SELECT SUM(amount)
           FROM petroleum_bank_deposits
           WHERE business_id = $1
         ), 0)
         - COALESCE((
           SELECT SUM(amount)
           FROM petroleum_admin_cash_submissions
           WHERE business_id = $1
         ), 0)
         - $5,
         COALESCE($6::date, CURRENT_DATE),
         COALESCE($7::time, CURRENT_TIME),
         $8
       )
       RETURNING *`,
      businessId,
      asUuidOrNull(body.submitted_by),
      body.submitted_by_name || null,
      body.receiver_name,
      amount,
      body.submission_date || null,
      body.submission_time || null,
      body.note || null,
    );

    return rows[0];
  }

  // ---------------------------------------------------------
  // Adjustment audit log
  // ---------------------------------------------------------

  async getUploadAdjustments(
    businessId: string,
    uploadId?: string,
    limit?: string,
  ) {
    let sql = `
      SELECT *
      FROM pump_upload_adjustments
      WHERE business_id = $1
    `;

    const params: any[] = [businessId];

    if (uploadId) {
      params.push(uploadId);
      sql += ` AND upload_id = $${params.length}`;
    }

    params.push(
      Math.min(500, Number.parseInt(limit || '', 10) || 200),
    );

    sql += `
      ORDER BY adjusted_at DESC
      LIMIT $${params.length}
    `;

    return {
      data: await this.query(sql, ...params),
    };
  }
}
