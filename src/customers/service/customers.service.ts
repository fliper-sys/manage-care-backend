import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '@app/common';

import { CreateCustomerDto } from '../dto/create-customer.dto';
import { UpdateCustomerDto } from '../dto/update-customer.dto';
import { ListCustomersDto } from '../dto/create-customer.dto';
import { RecordPurchaseDto } from '../dto/create-customer.dto';

@Injectable()
export class CustomersService {
  constructor(private readonly prisma: PrismaService) {}

  private readonly customers = () => this.prisma.customers;

  async findAll(businessId: string, dto: ListCustomersDto) {
    const page = Math.max(1, Number(dto.page) || 1);
    const limit = Math.min(100, Math.max(1, Number(dto.limit) || 20));
    const skip = (page - 1) * limit;

    const where: Prisma.customersWhereInput = {
      business_id: businessId,
    };

    if (dto.search?.trim()) {
      where.OR = [
        { name: { contains: dto.search.trim(), mode: 'insensitive' } },
        { phone: { contains: dto.search.trim(), mode: 'insensitive' } },
        { email: { contains: dto.search.trim(), mode: 'insensitive' } },
      ];
    }

    if (dto.isActive === 'true') {
      where.is_active = true;
    }

    if (dto.startDate || dto.endDate) {
      where.first_purchase_date = {
        ...(dto.startDate
          ? { gte: new Date(dto.startDate) }
          : {}),
        ...(dto.endDate
          ? { lte: new Date(dto.endDate) }
          : {}),
      };
    }

    const [data, total] = await this.prisma.$transaction([
      this.customers().findMany({
        where,
        orderBy: { created_at: 'desc' },
        skip,
        take: limit,
      }),
      this.customers().count({ where }),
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

  async findTop(businessId: string, requestedLimit?: string) {
    const parsed = Number.parseInt(requestedLimit ?? '', 10);
    const limit = Math.min(50, Math.max(1, parsed || 10));

    return this.customers().findMany({
      where: {
        business_id: businessId,
        is_active: true,
      },
      orderBy: { total_spent: 'desc' },
      take: limit,
    });
  }

  async findOne(businessId: string, id: string) {
    const customer = await this.customers().findFirst({
      where: {
        id,
        business_id: businessId,
      },
    });

    if (!customer) {
      throw new NotFoundException({ error: 'Customer not found' });
    }

    return customer;
  }

  async create(businessId: string, dto: CreateCustomerDto) {
    return this.customers().create({
      data: {
        business_id: businessId,
        name: dto.name,
        email: dto.email ?? null,
        phone: dto.phone ?? null,
        address: dto.address ?? null,
        city: dto.city ?? null,
        state: dto.state ?? null,
        notes: dto.notes ?? null,
      },
    });
  }

  async update(
    businessId: string,
    id: string,
    dto: UpdateCustomerDto,
  ) {
    const data: Prisma.customersUpdateManyMutationInput = {};

    if (dto.name !== undefined) data.name = dto.name;
    if (dto.email !== undefined) data.email = dto.email;
    if (dto.phone !== undefined) data.phone = dto.phone;
    if (dto.address !== undefined) data.address = dto.address;
    if (dto.city !== undefined) data.city = dto.city;
    if (dto.state !== undefined) data.state = dto.state;
    if (dto.is_active !== undefined) data.is_active = dto.is_active;
    if (dto.notes !== undefined) data.notes = dto.notes;

    if (Object.keys(data).length === 0) {
      throw new BadRequestException({ error: 'No fields to update' });
    }

    data.updated_at = new Date();

    const result = await this.customers().updateMany({
      where: { id, business_id: businessId },
      data,
    });

    if (result.count === 0) {
      throw new NotFoundException({ error: 'Customer not found' });
    }

    return this.findOne(businessId, id);
  }

  async recordPurchase(
    businessId: string,
    id: string,
    dto: RecordPurchaseDto,
  ) {
    const amount = Number(dto.amount);

    if (!Number.isFinite(amount)) {
      throw new BadRequestException({
        error: 'amount must be a number',
      });
    }

    const metadataJson =
      dto.metadata === undefined ? null : JSON.stringify(dto.metadata);

    const rows = await this.prisma.$queryRaw<
      Prisma.customersGetPayload<object>[]
    >`
      UPDATE customers
      SET
        total_transactions = total_transactions + 1,
        total_spent = total_spent + ${amount},
        average_order_value =
          (total_spent + ${amount}) / (total_transactions + 1),
        first_purchase_date =
          COALESCE(first_purchase_date, NOW()),
        last_purchase_date = NOW(),
        metadata =
          COALESCE(metadata, '{}'::jsonb)
          || COALESCE(${metadataJson}::jsonb, '{}'::jsonb),
        updated_at = NOW()
      WHERE id = ${id}
        AND business_id = ${businessId}
      RETURNING *
    `;

    if (rows.length === 0) {
      throw new NotFoundException({ error: 'Customer not found' });
    }

    return rows[0];
  }

  async mergeMetadata(
    businessId: string,
    id: string,
    metadata: Record<string, unknown>,
  ) {
    const metadataJson = JSON.stringify(metadata ?? {});

    const rows = await this.prisma.$queryRaw<
      Prisma.customersGetPayload<object>[]
    >`
      UPDATE customers
      SET
        metadata =
          COALESCE(metadata, '{}'::jsonb) || ${metadataJson}::jsonb,
        updated_at = NOW()
      WHERE id = ${id}
        AND business_id = ${businessId}
      RETURNING *
    `;

    if (rows.length === 0) {
      throw new NotFoundException({ error: 'Customer not found' });
    }

    return rows[0];
  }

  async remove(businessId: string, id: string) {
    const result = await this.customers().updateMany({
      where: { id, business_id: businessId },
      data: {
        is_active: false,
        updated_at: new Date(),
      },
    });

    if (result.count === 0) {
      throw new NotFoundException({ error: 'Customer not found' });
    }

    return { message: 'Customer deleted', id };
  }
}
