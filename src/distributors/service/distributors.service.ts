
import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '@app/common';
import { CreateDistributorDto } from '../dto/create-distributor.dto';
import { ListDistributorSalesDto } from '../dto/create-distributor.dto';
import { CreateDistributorSaleDto } from '../dto/create-distributor.dto';

type DbRow = Record<string, any>;

@Injectable()
export class DistributorsService {
  constructor(private readonly prisma: PrismaService) {}

  async findAll(businessId: string) {
    const data = await this.prisma.distributors.findMany({
      where: {
        business_id: businessId,
        is_active: true,
      },
      orderBy: { name: 'asc' },
    });

    return { data };
  }

  async create(
    businessId: string,
    dto: CreateDistributorDto,
  ) {
    const name = dto.name.trim();

    if (!name) {
      throw new BadRequestException('name is required');
    }

    return this.prisma.distributors.create({
      data: {
        business_id: businessId,
        name,
        contact_person: dto.contactPerson ?? null,
        phone: dto.phone ?? null,
        email: dto.email ?? null,
        address: dto.address ?? null,
        notes: dto.notes ?? null,
      },
    });
  }

  async findSales(
    businessId: string,
    dto: ListDistributorSalesDto,
  ) {
    const requestedLimit = Number(dto.limit) || 200;
    const limit = Math.min(500, Math.max(1, requestedLimit));

    const where: Prisma.distributor_salesWhereInput = {
      business_id: businessId,
      ...(dto.distributorId
        ? { distributor_id: dto.distributorId }
        : {}),
    };

    const data = await this.prisma.distributor_sales.findMany({
      where,
      orderBy: { created_at: 'desc' },
      take: limit,
    });

    return { data };
  }

  async createSale(
    businessId: string,
    dto: CreateDistributorSaleDto,
    authenticatedUserId?: string,
  ) {
    const quantity = Number(dto.quantity);
    const unitPrice = Number(dto.unitPrice);
    const discount = Number(dto.discountPercent ?? 0);

    if (!Number.isFinite(quantity) || quantity <= 0) {
      throw new BadRequestException({
        error: 'quantity must be greater than zero',
      });
    }

    if (!Number.isFinite(unitPrice) || unitPrice < 0) {
      throw new BadRequestException({
        error: 'unitPrice must be a non-negative number',
      });
    }

    if (
      !Number.isFinite(discount) ||
      discount < 0 ||
      discount > 100
    ) {
      throw new BadRequestException({
        error: 'discountPercent must be between 0 and 100',
      });
    }

    const discountedUnitPrice =
      unitPrice * (1 - discount / 100);

    const totalAmount = discountedUnitPrice * quantity;

    if (!Number.isFinite(totalAmount)) {
      throw new BadRequestException('Invalid sale total');
    }

    return this.prisma.$transaction(
      async (tx) => {
        // 1. Confirm that the distributor belongs to this business.
        const distributors = await tx.$queryRaw<DbRow[]>`
          SELECT *
          FROM distributors
          WHERE id = ${dto.distributorId}
            AND business_id = ${businessId}
          LIMIT 1
        `;

        if (distributors.length === 0) {
          throw new NotFoundException({
            error: 'Distributor not found',
          });
        }

        const distributor = distributors[0];

        if (!distributor.is_active) {
          throw new BadRequestException(
            'Distributor is inactive',
          );
        }

        // 2. Lock the inventory row to prevent concurrent sales
        // from deducting the same available stock.
        const products = await tx.$queryRaw<DbRow[]>`
          SELECT *
          FROM inventory
          WHERE id = ${dto.productId}
            AND business_id = ${businessId}
          FOR UPDATE
        `;

        if (products.length === 0) {
          throw new NotFoundException({
            error: 'Product not found',
          });
        }

        const product = products[0];
        const currentQuantity = Number(product.quantity);

        if (
          !Number.isFinite(currentQuantity) ||
          currentQuantity < quantity
        ) {
          throw new BadRequestException({
            error: 'Insufficient stock for distributor sale',
          });
        }

        const updatedQuantity = currentQuantity - quantity;

        // 3. Deduct inventory.
        await tx.$executeRaw`
          UPDATE inventory
          SET quantity = ${updatedQuantity},
              updated_at = NOW()
          WHERE id = ${dto.productId}
            AND business_id = ${businessId}
        `;

        const workerId =
          dto.salesRepId || authenticatedUserId || null;

        // 4. Create the main sales record.
        const sales = await tx.$queryRaw<DbRow[]>`
          INSERT INTO sales (
            business_id,
            worker_id,
            worker_name,
            total_amount,
            final_amount,
            payment_method,
            status,
            sale_type,
            created_by,
            notes
          )
          VALUES (
            ${businessId},
            ${workerId},
            ${dto.salesRepName ?? null},
            ${totalAmount},
            ${totalAmount},
            'distributor',
            'completed',
            'distributor',
            ${workerId},
            ${dto.notes ?? null}
          )
          RETURNING *
        `;

        const sale = sales[0];

        // 5. Record the individual sale item.
        await tx.$executeRaw`
          INSERT INTO sale_items (
            sale_id,
            product_id,
            product_name,
            quantity,
            unit_price,
            discount,
            total
          )
          VALUES (
            ${sale.id},
            ${dto.productId},
            ${product.name},
            ${quantity},
            ${discountedUnitPrice},
            ${unitPrice - discountedUnitPrice},
            ${totalAmount}
          )
        `;

        // 6. Record the inventory movement.
        const historyMetadata = JSON.stringify({
          distributorId: dto.distributorId,
          distributorName: distributor.name,
        });

        await tx.$executeRaw`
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
            ${dto.productId},
            'distributor_sale',
            ${-quantity},
            ${updatedQuantity},
            ${dto.notes ?? null},
            ${dto.salesRepId ?? null},
            ${dto.salesRepName ?? null},
            ${historyMetadata}::jsonb
          )
        `;

        // 7. Create the dedicated distributor sales ledger entry.
        const distributorSales = await tx.$queryRaw<DbRow[]>`
          INSERT INTO distributor_sales (
            business_id,
            sale_id,
            distributor_id,
            distributor_name,
            product_id,
            product_name,
            quantity,
            unit_price,
            discount_percent,
            discounted_unit_price,
            total_amount,
            sales_rep_id,
            sales_rep_name,
            notes
          )
          VALUES (
            ${businessId},
            ${sale.id},
            ${dto.distributorId},
            ${distributor.name},
            ${dto.productId},
            ${product.name},
            ${quantity},
            ${unitPrice},
            ${discount},
            ${discountedUnitPrice},
            ${totalAmount},
            ${dto.salesRepId ?? null},
            ${dto.salesRepName ?? null},
            ${dto.notes ?? null}
          )
          RETURNING *
        `;

        // Prisma commits when the callback completes successfully.
        // Any thrown error rolls back all operations in this transaction.
        return distributorSales[0];
      },
      {
        maxWait: 5000,
        timeout: 15000,
      },
    );
  }
}
