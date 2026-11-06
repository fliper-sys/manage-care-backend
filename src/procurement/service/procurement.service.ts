
import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '@app/common';

const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function asUuidOrNull(value: unknown): string | null {
  return typeof value === 'string' && UUID_RE.test(value)
    ? value
    : null;
}

interface ProcurementItemInput {
  product_id?: string;
  productId?: string;
  name?: string;
  quantity?: number | string;
  cost?: number | string;
  unit?: string;
  purchase_quantity?: number | string;
  purchaseQuantity?: number | string;
  purchase_unit?: string;
  purchaseUnit?: string;
  purchase_unit_cost?: number | string;
  purchaseUnitCost?: number | string;
  batch_label?: string;
  batchLabel?: string;
  expiry_date?: string | null;
  expiryDate?: string | null;
  purchase_total?: number | string;
  purchaseTotal?: number | string;
}

interface ProcurementSnapshotItem {
  productId: string;
  name: string;
  quantity: number;
  unit: string;
  cost: number;
  total: number;
  purchaseQuantity: number;
  purchaseUnit: string;
  purchaseUnitCost: number;
  batchLabel: string | null;
  expiryDate: string | null;
}

interface CreateProcurementDto {
  items: ProcurementItemInput[];
  supplier_id?: string;
  supplier_name?: string;
  invoice_ref?: string;
  reference_image_url?: string;
  created_by?: string;
  created_by_name?: string;
  created_by_email?: string;
  store_id?: string;
  store_name?: string;
  source_type?: string;
  baker_id?: string;
  baker_name?: string;
  sales_rep_id?: string;
  sales_rep_name?: string;
  notes?: string;
}

@Injectable()
export class ProcurementService {
  constructor(private readonly prisma: PrismaService) {}

  /**
   * GET /procurement/:businessId
   * List procurements, optionally filtered by sourceType.
   */
  async getProcurements(
    businessId: string,
    sourceType?: string,
  ) {
    const rows = await this.prisma.$queryRaw<any[]>(
      Prisma.sql`
        SELECT *
        FROM procurements
        WHERE business_id = ${businessId}
        ${
          sourceType
            ? Prisma.sql`AND source_type = ${sourceType}`
            : Prisma.empty
        }
        ORDER BY created_at DESC
      `,
    );

    return { data: rows };
  }

  /**
   * GET /procurement/:businessId/product/:productId
   *
   * Fetch real inventory batches and synthesize legacy batch records
   * from procurement.items JSONB snapshots where necessary.
   */
  async getProductBatches(
    businessId: string,
    productId: string,
  ) {
    const inventoryId = asUuidOrNull(productId);

    if (!inventoryId) {
      return { data: [] };
    }

    const [batches, legacyBatches] = await Promise.all([
      this.prisma.$queryRaw<any[]>(
        Prisma.sql`
          SELECT *
          FROM inventory_batches
          WHERE business_id = ${businessId}
            AND inventory_id = ${inventoryId}
          ORDER BY created_at DESC
        `,
      ),

      this.prisma.$queryRaw<any[]>(
        Prisma.sql`
          SELECT
            p.id AS id,
            p.id AS procurement_id,
            item->>'productId' AS inventory_id,
            item->>'batchLabel' AS batch_label,
            (item->>'quantity')::numeric AS quantity,
            (item->>'quantity')::numeric AS remaining_quantity,
            item->>'unit' AS unit,
            (item->>'cost')::numeric AS cost,
            (item->>'total')::numeric AS total,
            (item->>'purchaseQuantity')::numeric AS purchase_quantity,
            item->>'purchaseUnit' AS purchase_unit,
            (item->>'purchaseUnitCost')::numeric AS purchase_unit_cost,
            item->>'expiryDate' AS expiry_date,
            p.supplier_name AS supplier_name,
            p.invoice_ref AS invoice_ref,
            p.reference_image_url AS reference_image_url,
            p.created_at AS created_at
          FROM procurements p,
               jsonb_array_elements(p.items) AS item
          WHERE p.business_id = ${businessId}
            AND item->>'productId' = ${inventoryId}
            AND NOT EXISTS (
              SELECT 1
              FROM inventory_batches b
              WHERE b.procurement_id = p.id
                AND b.inventory_id = ${inventoryId}
            )
          ORDER BY p.created_at DESC
        `,
      ),
    ]);

    const combined = [...batches, ...legacyBatches].sort(
      (a, b) =>
        new Date(b.created_at).getTime() -
        new Date(a.created_at).getTime(),
    );

    return { data: combined };
  }

  /**
   * GET /procurement/:businessId/:id
   * Get one procurement belonging to the business.
   */
  async getProcurement(
    businessId: string,
    id: string,
  ) {
    const rows = await this.prisma.$queryRaw<any[]>(
      Prisma.sql`
        SELECT *
        FROM procurements
        WHERE id = ${id}
          AND business_id = ${businessId}
        LIMIT 1
      `,
    );

    if (rows.length === 0) {
      throw new NotFoundException('Procurement not found');
    }

    return rows[0];
  }

  /**
   * Normalize and validate procurement items before writing anything.
   */
  private prepareItems(
    items: ProcurementItemInput[],
  ): ProcurementSnapshotItem[] {
    if (!Array.isArray(items) || items.length === 0) {
      throw new BadRequestException(
        'items must be a non-empty array',
      );
    }

    return items.map((item) => {
      const productId = asUuidOrNull(
        item.product_id || item.productId,
      );

      const name = String(item.name || '').trim();
      const quantity = Number(item.quantity);
      const cost = Number(item.cost);
      const unit = item.unit || '';

      const purchaseQuantity = Number(
        item.purchase_quantity ??
          item.purchaseQuantity ??
          quantity,
      );

      const purchaseUnit =
        item.purchase_unit ||
        item.purchaseUnit ||
        unit;

      const purchaseUnitCost = Number(
        item.purchase_unit_cost ??
          item.purchaseUnitCost ??
          cost,
      );

      const batchLabel =
        String(
          item.batch_label || item.batchLabel || '',
        ).trim() || null;

      const expiryDate =
        item.expiry_date || item.expiryDate || null;

      const itemTotal = Number(
        item.purchase_total ??
          item.purchaseTotal ??
          purchaseQuantity * purchaseUnitCost,
      );

      if (
        !productId ||
        !name ||
        !Number.isFinite(quantity) ||
        quantity <= 0 ||
        !Number.isFinite(cost) ||
        cost < 0 ||
        !Number.isFinite(purchaseQuantity) ||
        purchaseQuantity <= 0 ||
        !Number.isFinite(purchaseUnitCost) ||
        purchaseUnitCost < 0 ||
        !Number.isFinite(itemTotal) ||
        itemTotal < 0
      ) {
        throw new BadRequestException(
          'Each procurement item needs a valid inventory product, quantity, and cost',
        );
      }

      return {
        productId,
        name,
        quantity,
        unit,
        cost,
        total: itemTotal,
        purchaseQuantity,
        purchaseUnit,
        purchaseUnitCost,
        batchLabel,
        expiryDate,
      };
    });
  }

  /**
   * POST /procurement/:businessId
   *
   * Atomically:
   * 1. Validate and snapshot procurement items.
   * 2. Insert procurement header.
   * 3. Lock and update each inventory item.
   * 4. Calculate weighted-average cost.
   * 5. Insert inventory batches.
   * 6. Insert inventory history.
   */
  async createProcurement(
    businessId: string,
    dto: CreateProcurementDto,
  ) {
    const itemsSnapshot = this.prepareItems(dto.items);

    const totalCost = itemsSnapshot.reduce(
      (sum, item) => sum + item.total,
      0,
    );

    const totalQuantity = itemsSnapshot.reduce(
      (sum, item) => sum + item.quantity,
      0,
    );

    return this.prisma.$transaction(
      async (tx) => {
        // Pass 1: create the procurement header.
        const procurementRows = await tx.$queryRaw<any[]>(
          Prisma.sql`
            INSERT INTO procurements (
              business_id,
              supplier_name,
              total_amount,
              status,
              notes,
              created_by,
              items,
              total_quantity,
              items_count,
              invoice_ref,
              reference_image_url,
              store_id,
              store_name,
              source_type,
              created_by_name,
              created_by_email,
              baker_id,
              baker_name,
              sales_rep_id,
              sales_rep_name
            )
            VALUES (
              ${businessId},
              ${dto.supplier_name || null},
              ${totalCost},
              'completed',
              ${dto.notes || null},
              ${dto.created_by || null},
              ${JSON.stringify(itemsSnapshot)}::jsonb,
              ${totalQuantity},
              ${itemsSnapshot.length},
              ${dto.invoice_ref || null},
              ${dto.reference_image_url || null},
              ${dto.store_id || null},
              ${dto.store_name || null},
              ${dto.source_type || null},
              ${dto.created_by_name || null},
              ${dto.created_by_email || null},
              ${dto.baker_id || null},
              ${dto.baker_name || null},
              ${dto.sales_rep_id || null},
              ${dto.sales_rep_name || null}
            )
            RETURNING *
          `,
        );

        const procurement = procurementRows[0];

        // Pass 2: update inventory and create batch/history records.
        for (const snapshot of itemsSnapshot) {
          const productId = snapshot.productId;

          // Lock the inventory row so concurrent procurements
          // cannot calculate weighted cost from stale quantities.
          const inventoryRows = await tx.$queryRaw<any[]>(
            Prisma.sql`
              SELECT *
              FROM inventory
              WHERE id = ${productId}
                AND business_id = ${businessId}
              FOR UPDATE
            `,
          );

          if (inventoryRows.length === 0) {
            throw new BadRequestException(
              'A procurement product was not found in this business inventory',
            );
          }

          const inventory = inventoryRows[0];

          const existingQuantity =
            Number(inventory.quantity) || 0;

          const existingCost =
            Number(inventory.cost_price) || 0;

          const updatedQuantity =
            existingQuantity + snapshot.quantity;

          const weightedCost =
            updatedQuantity <= 0
              ? snapshot.cost
              : (
                  existingQuantity * existingCost +
                  snapshot.quantity * snapshot.cost
                ) / updatedQuantity;

          // Update inventory quantity and weighted-average cost.
          await tx.$executeRaw(
            Prisma.sql`
              UPDATE inventory
              SET
                quantity = ${updatedQuantity},
                cost_price = ${weightedCost},
                updated_at = NOW()
              WHERE id = ${productId}
                AND business_id = ${businessId}
            `,
          );

          // Create batch record.
          const batchRows = await tx.$queryRaw<any[]>(
            Prisma.sql`
              INSERT INTO inventory_batches (
                business_id,
                inventory_id,
                procurement_id,
                batch_label,
                quantity,
                remaining_quantity,
                unit,
                cost,
                total,
                purchase_quantity,
                purchase_unit,
                purchase_unit_cost,
                expiry_date,
                supplier_name,
                invoice_ref,
                reference_image_url
              )
              VALUES (
                ${businessId},
                ${productId},
                ${procurement.id},
                ${snapshot.batchLabel},
                ${snapshot.quantity},
                ${snapshot.quantity},
                ${snapshot.unit},
                ${snapshot.cost},
                ${snapshot.total},
                ${snapshot.purchaseQuantity},
                ${snapshot.purchaseUnit},
                ${snapshot.purchaseUnitCost},
                ${snapshot.expiryDate}::date,
                ${dto.supplier_name || null},
                ${dto.invoice_ref || null},
                ${dto.reference_image_url || null}
              )
              RETURNING id
            `,
          );

          const batchId = batchRows[0].id;

          // Record inventory history.
          await tx.$executeRaw(
            Prisma.sql`
              INSERT INTO inventory_history (
                business_id,
                inventory_id,
                change_type,
                quantity_change,
                quantity_after,
                notes,
                performed_by_id,
                performed_by_name,
                metadata
              )
              VALUES (
                ${businessId},
                ${productId},
                'procurement',
                ${snapshot.quantity},
                ${updatedQuantity},
                ${dto.invoice_ref || null},
                ${dto.created_by || null},
                ${dto.created_by_name || null},
                ${JSON.stringify({ batchId })}::jsonb
              )
            `,
          );
        }

        return procurement;
      },
    );
  }
}
