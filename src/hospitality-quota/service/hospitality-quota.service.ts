import {
  ConflictException,
  Injectable,
} from '@nestjs/common';

import { PrismaService } from '@app/common';

export const HOSPITALITY_LIMITS = {
  tier1: {
    rooms: 15,
    suites: 0,
    workers: 7,
    restaurant_tables: 10,
    bar_tables: 15,
    branches: 0,
  },
  tier2: {
    rooms: 25,
    suites: 5,
    workers: 15,
    restaurant_tables: 20,
    bar_tables: 25,
    branches: 1,
  },
  tier3: {
    rooms: 40,
    suites: 10,
    workers: 25,
    restaurant_tables: 30,
    bar_tables: 35,
    branches: 2,
  },
  unlimited: {
    rooms: null,
    suites: null,
    workers: null,
    restaurant_tables: null,
    bar_tables: null,
    branches: null,
  },
} as const;

export type HospitalityResource =
  | 'rooms'
  | 'suites'
  | 'workers'
  | 'restaurant_tables'
  | 'bar_tables'
  | 'branches';

export type HospitalityTier = keyof typeof HOSPITALITY_LIMITS;

export interface HospitalityQuota {
  limit: number | null;
  usage: number;
}

@Injectable()
export class HospitalityQuotaService {
  constructor(
    private readonly prisma: PrismaService,
  ) {}

  private normalizeBusinessType(value: unknown): string {
    return String(value ?? '')
      .trim()
      .toLowerCase()
      .split('/')
      .pop()!
      .replaceAll('_', ' ');
  }

  private isHospitalityBusinessType(
    value: unknown,
  ): boolean {
    const type = this.normalizeBusinessType(value);

    return new Set([
      'hotel',
      'hospitality',
      'hospitality business',
      'apartment',
      'guest inn',
      'guesthouse',
      'lodge',
    ]).has(type);
  }

  private resolveTier(business: {
    subscription_tier: string | null;
    subscription_plan: string | null;
  }): HospitalityTier {
    const allowed = Object.keys(
      HOSPITALITY_LIMITS,
    ) as HospitalityTier[];

    const storedTier = String(
      business.subscription_tier ?? '',
    )
      .trim()
      .toLowerCase();

    if (allowed.includes(storedTier as HospitalityTier)) {
      return storedTier as HospitalityTier;
    }

    const aliases: Record<string, HospitalityTier> = {
      t1: 'tier1',
      t2: 'tier2',
      t3: 'tier3',
      basic: 'tier1',
      starter: 'tier1',
      pro: 'tier3',
      professional: 'tier3',
      premium: 'tier3',
      enterprise: 'unlimited',
    };

    if (aliases[storedTier]) {
      return aliases[storedTier];
    }

    const plan = String(
      business.subscription_plan ?? '',
    )
      .trim()
      .toLowerCase();

    const match = `${storedTier} ${plan}`.match(
      /(?:^|[_-])(tier[123]|unlimited)(?:[_-]|$)/,
    );

    return match
      ? (match[1] as HospitalityTier)
      : 'tier1';
  }

  async getQuota(
    businessId: string,
    resource: HospitalityResource,
  ): Promise<HospitalityQuota | null> {
    const business = await this.prisma.businesses.findUnique({
      where: { id: businessId },
      select: {
        business_type: true,
        subscription_tier: true,
        subscription_plan: true,
      },
    });

    if (
      !business ||
      !this.isHospitalityBusinessType(
        business.business_type,
      )
    ) {
      return null;
    }

    const tier = this.resolveTier(business);
    const limit = HOSPITALITY_LIMITS[tier][resource];

    if (limit === null) {
      return {
        limit: null,
        usage: 0,
      };
    }

    const usage = await this.getUsage(
      businessId,
      resource,
    );

    return {
      limit,
      usage,
    };
  }

  private async getUsage(
    businessId: string,
    resource: HospitalityResource,
  ): Promise<number> {
    switch (resource) {
      case 'rooms':
        return this.prisma.hotel_rooms.count({
          where: {
            business_id: businessId,
              NOT: {
                type: {
                  equals: 'suite',
                  mode: 'insensitive',
                },
              },
          },
        });

      case 'suites':
        return this.prisma.hotel_rooms.count({
          where: {
            business_id: businessId,
            type: { equals: 'suite', mode: 'insensitive' },
          },
        });

      case 'workers':
        return this.prisma.workers.count({
          where: {
            business_id: businessId,
            OR: [
              { is_active: true },
              { is_active: null },
            ],
          },
        });

      case 'restaurant_tables':
        return this.prisma.restaurant_tables.count({
          where: {
            business_id: businessId,
          },
        });

      case 'bar_tables':
        return this.prisma.bar_tables.count({
          where: {
            business_id: businessId,
          },
        });

      case 'branches':
        return this.prisma.stores.count({
          where: {
            business_id: businessId,
            is_active: true,
          },
        });
    }
  }

  async assertWithinQuota(
    businessId: string,
    resource: HospitalityResource,
  ): Promise<void> {
    const quota = await this.getQuota(
      businessId,
      resource,
    );

    // Preserve the original behavior for non-hospitality
    // businesses and resources with unlimited quotas.
    if (!quota || quota.limit === null) {
      return;
    }

    if (quota.usage >= quota.limit) {
      throw new ConflictException({
        error: `Subscription ${resource.replaceAll('_', ' ')} limit reached`,
        limit_type: resource,
        limit: quota.limit,
        current_usage: quota.usage,
      });
    }
  }
}

