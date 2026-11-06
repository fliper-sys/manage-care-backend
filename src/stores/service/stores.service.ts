
import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';

import { PrismaService } from '@app/common';
import { HospitalityQuotaService } from 'src/hospitality-quota/service/hospitality-quota.service';

@Injectable()
export class StoresService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly quotaService: HospitalityQuotaService,
  ) {}

  private get db(): any {
    return this.prisma as any;
  }

  // ============================================================
  // ADMINISTRATIVE BRANCH LIMIT
  // ============================================================

  private async getAdministrativeBranchLimit(
    businessId: string,
  ): Promise<{ limit: number; usage: number } | null> {
    const business = await this.db.businesses.findUnique({
      where: { id: businessId },
      select: {
        business_type: true,
        subscription_tier: true,
      },
    });

    if (
      !business ||
      String(business.business_type).toLowerCase() !== 'administrative'
    ) {
      return null;
    }

    const tier = String(
      business.subscription_tier || 'tier1',
    )
      .toLowerCase()
      .replace(/_/g, '');

    const limits: Record<string, number | null> = {
      tier1: 0,
      tier2: 2,
      tier3: 5,
      premium: 10,
      enterprise: null,
    };

    const limit = limits[tier] ?? 0;

    // Enterprise has unlimited branches.
    if (limit === null) {
      return null;
    }

    const usage = await this.db.stores.count({
      where: {
        business_id: businessId,
        is_active: true,
      },
    });

    return {
      limit,
      usage,
    };
  }

  // ============================================================
  // CHECK BRANCH QUOTAS
  // ============================================================

  private async checkBranchQuota(businessId: string) {
    // First enforce the hospitality branch quota.
    await this.quotaService.assertWithinQuota(
      businessId,
      'branches',
    );

    // Then enforce administrative subscription limits.
    const quota = await this.getAdministrativeBranchLimit(
      businessId,
    );

    if (quota && quota.usage >= quota.limit) {
      throw new ConflictException({
        error: 'Subscription branch limit reached',
        limit_type: 'branches',
        limit: quota.limit,
        current_usage: quota.usage,
      });
    }
  }

  // ============================================================
  // GET STORES
  // ============================================================

  async findStores(businessId: string) {
    return this.db.stores.findMany({
      where: {
        business_id: businessId,
        is_active: true,
      },
      orderBy: {
        name: 'asc',
      },
    });
  }

  // ============================================================
  // CREATE STORE
  // ============================================================

  async createStore(businessId: string, body: any) {
    const {
      name,
      location,
      address,
      phone,
    } = body;

    if (!name) {
      throw new BadRequestException({
        error: 'name is required',
      });
    }

    // Enforce both hospitality and administrative limits.
    await this.checkBranchQuota(businessId);

    return this.db.stores.create({
      data: {
        business_id: businessId,
        name,
        location: location ?? null,
        address: address ?? null,
        phone: phone ?? null,
      },
    });
  }

  // ============================================================
  // UPDATE STORE
  // ============================================================

  async updateStore(
    businessId: string,
    id: string,
    body: any,
  ) {
    const {
      name,
      location,
      address,
      phone,
      is_active,
    } = body;

    const data: Record<string, any> = {};

    if (name !== undefined) data.name = name;
    if (location !== undefined) data.location = location;
    if (address !== undefined) data.address = address;
    if (phone !== undefined) data.phone = phone;
    if (is_active !== undefined) data.is_active = is_active;

    if (Object.keys(data).length === 0) {
      throw new BadRequestException({
        error: 'No fields to update',
      });
    }

    const existing = await this.db.stores.findFirst({
      where: {
        id,
        business_id: businessId,
      },
    });

    if (!existing) {
      throw new NotFoundException({
        error: 'Store not found',
      });
    }

    // If an inactive store is being reactivated, enforce quotas.
    if (is_active === true && !existing.is_active) {
      await this.checkBranchQuota(businessId);
    }

    return this.db.stores.update({
      where: {
        id,
      },
      data: {
        ...data,
        updated_at: new Date(),
      },
    });
  }

  // ============================================================
  // DELETE STORE (SOFT DELETE)
  // ============================================================

  async deleteStore(
    businessId: string,
    id: string,
  ) {
    const existing = await this.db.stores.findFirst({
      where: {
        id,
        business_id: businessId,
      },
    });

    if (!existing) {
      throw new NotFoundException({
        error: 'Store not found',
      });
    }

    await this.db.stores.update({
      where: {
        id,
      },
      data: {
        is_active: false,
        updated_at: new Date(),
      },
    });

    return {
      message: 'Store deleted',
      id,
    };
  }
}
