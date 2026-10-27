
import { Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '@app/common';
import { CreateInvoiceDto } from '../dto/create-invoice.dto';

@Injectable()
export class InvoicesService {
  constructor(private readonly prisma: PrismaService) {}

  async findByBusiness(businessId: string) {
    const data = await this.prisma.invoices.findMany({
      where: {
        business_id: businessId,
      },
      orderBy: {
        created_at: 'desc',
      },
      take: 200,
    });

    return { data };
  }

  async create(
    businessId: string,
    dto: CreateInvoiceDto,
  ) {
    const {
      invoiceNumber,
      status,
      source,
      customerId,
      customerName,
      customerEmail,
      customerPhone,
      items,
      subtotal,
      tax,
      discount,
      total,
      createdBy,
      createdByName,
    } = dto;

    return this.prisma.invoices.create({
      data: {
        business_id: businessId,
        invoice_number: invoiceNumber,
        status: status || 'draft',
        source: source || null,
        customer_id: customerId || null,
        customer_name: customerName || null,
        customer_email: customerEmail || null,
        customer_phone: customerPhone || null,
        items: (items ?? []) as Prisma.InputJsonValue,
        subtotal: subtotal ?? 0,
        tax: tax ?? 0,
        discount: discount ?? 0,
        total: total ?? 0,
        created_by: createdBy || null,
        created_by_name: createdByName || null,
      },
    });
  }
}
