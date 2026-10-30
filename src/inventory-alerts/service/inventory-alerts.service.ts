
import {
  Injectable,
  NotFoundException,
} from '@nestjs/common';

import { Prisma } from '@prisma/client';
import { PrismaService } from '@app/common';

type InventorySeverity = 'normal' | 'warning' | 'critical';

@Injectable()
export class InventoryAlertsService {
  constructor(
    private readonly prisma: PrismaService,
  ) {}

  private computeSeverity(
    quantity: number,
    minThreshold: number,
  ): InventorySeverity {
    if (minThreshold <= 0) {
      return 'normal';
    }

    const percentage = (quantity / minThreshold) * 100;

    if (percentage <= 25) {
      return 'critical';
    }

    if (percentage <= 50) {
      return 'warning';
    }

    return 'normal';
  }

  async findByBusiness(businessId: string) {
    // Fetch currently active low-stock products.
    const inventory = await this.prisma.inventory.findMany({
      where: {
        business_id: businessId,
        is_active: true,
        min_stock_level: {
          gt: 0,
        },
        quantity: {
          lte: this.prisma.inventory.fields.min_stock_level,
        },
      },
      select: {
        id: true,
        name: true,
        quantity: true,
        min_stock_level: true,
      },
    });

    if (inventory.length === 0) {
      return { data: [] };
    }

    // Fetch acknowledgements, newest first.
    const productIds = inventory.map((item) => item.id);

    const acknowledgements =
      await this.prisma.inventory_alert_acks.findMany({
        where: {
          business_id: businessId,
          product_id: {
            in: productIds,
          },
        },
        orderBy: {
          acknowledged_at: 'desc',
        },
        distinct: ['product_id'],
        select: {
          product_id: true,
          severity: true,
          acknowledged_at: true,
        },
      });

    const acksByProduct = new Map(
      acknowledgements.map((ack) => [
        ack.product_id,
        ack,
      ]),
    );

    const alerts = inventory.map((item) => {
      const quantity = Number(item.quantity);
      const minThreshold = Number(item.min_stock_level);

      const severity = this.computeSeverity(
        quantity,
        minThreshold,
      );

      const ack = acksByProduct.get(item.id);

      const acknowledged =
        !!ack && ack.severity === severity;

      return {
        id: item.id,
        businessId,
        productId: item.id,
        productName: item.name,
        currentStock: Math.round(quantity),
        minimumThreshold: Math.round(minThreshold),
        reorderQuantity: minThreshold > 0
          ? Math.round(minThreshold * 2)
          : 50,
        severity,
        isActive: true,
        acknowledged,
        acknowledgedAt: acknowledged
          ? ack.acknowledged_at
          : null,
        createdAt: null,
        updatedAt: null,
      };
    });

    return { data: alerts };
  }

  async acknowledge(
    businessId: string,
    productId: string,
    userId: string,
  ) {
    // Ensure the product belongs to the requested business.
    const item = await this.prisma.inventory.findFirst({
      where: {
        id: productId,
        business_id: businessId,
      },
      select: {
        id: true,
        quantity: true,
        min_stock_level: true,
      },
    });

    if (!item) {
      throw new NotFoundException({
        error: 'Product not found',
      });
    }

    const severity = this.computeSeverity(
      Number(item.quantity),
      Number(item.min_stock_level),
    );

    return this.prisma.inventory_alert_acks.create({
      data: {
        business_id: businessId,
        product_id: productId,
        severity,
        acknowledged_by: userId,
      },
    });
  }
}
