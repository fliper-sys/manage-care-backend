import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '@app/common';
import { CreateBusinessDto } from '../dto/create-business.dto';

@Injectable()
export class BusinessesService {
  constructor(private readonly prisma: PrismaService) {}

  /** Active businesses the user owns or is an active member of. */
  listForUser(userId: string) {
    return this.prisma.businesses.findMany({
      where: {
        is_active: true,
        is_deleted: false,
        OR: [
          { owner_id: userId },
          { business_members: { some: { user_id: userId, is_active: true } } },
        ],
      },
      orderBy: { created_at: 'desc' },
    });
  }

  /**
   * Restriction state of one business. Unlike findOne this also answers for
   * restricted, deactivated or deleted businesses, which is the whole point.
   */
  async restrictionState(businessId: string) {
    const b = await this.prisma.businesses.findUnique({
      where: { id: businessId },
      select: {
        id: true,
        name: true,
        is_active: true,
        is_deleted: true,
        is_restricted: true,
        restriction_status: true,
        restriction_reason: true,
        phone: true,
      },
    });
    if (!b) throw new NotFoundException('Business not found');
    const rows = await this.prisma.$queryRaw<{ settings: any }[]>`
      SELECT settings FROM admin_settings WHERE id = 'admin_settings' LIMIT 1`;
    const s = rows[0]?.settings ?? {};
    const status = (b.restriction_status ?? '').toLowerCase();
    const restricted =
      b.is_restricted === true ||
      b.is_deleted === true ||
      b.is_active === false ||
      ['deleted', 'inactive', 'deactivated', 'restricted', 'suspended', 'blocked'].includes(
        status,
      );
    let reason = b.restriction_reason ?? '';
    if (!reason) {
      if (b.is_deleted) {
        reason =
          'This business was deleted by admin and can only be restored by support.';
      } else if (b.is_active === false || status === 'deactivated') {
        reason =
          'This business is currently deactivated. Contact customer care for support.';
      }
    }
    return {
      business_id: b.id,
      business_name: b.name || b.id,
      is_restricted: restricted,
      restriction_reason: reason,
      customer_care_whatsapp:
        s.customerCareWhatsapp ??
        s.supportWhatsapp ??
        s.customerCarePhone ??
        b.phone ??
        '',
    };
  }

  /** Restriction state of the user's own business, owned first. */
  async restrictionForUser(userId: string) {
    const b = await this.prisma.businesses.findFirst({
      where: {
        OR: [
          { owner_id: userId },
          { business_members: { some: { user_id: userId, is_active: true } } },
        ],
      },
      orderBy: { created_at: 'desc' },
      select: { id: true },
    });
    if (!b) return null;
    return this.restrictionState(b.id);
  }

  async lookupByOwner(owner: string) {
    const input = owner.trim();
    const isEmail = input.includes('@');
    const isUuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(
      input,
    );
    if (!isEmail && !isUuid) return { data: [] };

    const rows = await this.prisma.businesses.findMany({
      where: {
        is_active: true,
        is_deleted: false,
        profiles_businesses_owner_idToprofiles: isEmail
          ? { email: { equals: input, mode: 'insensitive' } }
          : { id: input },
      },
      select: { id: true, name: true, business_type: true },
      orderBy: { created_at: 'desc' },
      take: 20,
    });
    return { data: rows };
  }

  async findOne(businessId: string) {
    const business = await this.prisma.businesses.findFirst({
      where: { id: businessId, is_active: true, is_deleted: false },
    });
    if (!business) {
      throw new NotFoundException('Business not found');
    }
    return business;
  }

  /** Creates a business owned by the caller on the free plan. */
  async create(userId: string, dto: CreateBusinessDto) {
    return this.prisma.$transaction(async (tx) => {
      const business = await tx.businesses.create({
        data: {
          name: dto.name.trim(),
          business_type: dto.business_type ?? null,
          owner_id: userId,
          address: dto.address ?? null,
          phone: dto.phone ?? null,
          email: dto.email ?? null,
          currency: dto.currency ?? 'NGN',
          logo_url: dto.logo_url ?? null,
          subscription_tier: 'free',
          subscription_plan: 'free',
          is_active: true,
        },
      });

      await tx.business_members.create({
        data: {
          user_id: userId,
          business_id: business.id,
          role: 'owner',
          is_owner: true,
          is_active: true,
        },
      });

      // Only set the current business when the user has none yet.
      await tx.profiles.updateMany({
        where: { id: userId, current_business_id: null },
        data: { current_business_id: business.id, updated_at: new Date() },
      });

      return business;
    });
  }

  /**
   * The business the signed-in user works in, as an owner or as a worker,
   * in the shape the app's session loader expects.
   */
  async resolveSession(userId: string) {
    const owned = await this.prisma.businesses.findFirst({
      where: {
        is_active: true,
        is_deleted: false,
        OR: [
          { owner_id: userId },
          {
            business_members: {
              some: { user_id: userId, is_active: true, is_owner: true },
            },
          },
        ],
      },
      orderBy: { created_at: 'desc' },
      include: {
        business_members: { where: { user_id: userId, is_owner: true } },
      },
    });

    if (owned) {
      const { business_members: members, ...business } = owned;
      const link = members[0];

      if (!link) {
        // Older imported owner accounts have a business but no membership
        // row. Repair only a missing row; never reactivate one an
        // administrator disabled.
        await this.prisma.business_members.createMany({
          data: [
            {
              user_id: userId,
              business_id: business.id,
              role: 'owner',
              is_owner: true,
              is_active: true,
            },
          ],
          skipDuplicates: true,
        });
      }

      return {
        membership: {
          business_id: business.id,
          role: 'owner',
          permissions: link?.permissions ?? {},
          store_id: link?.store_id ?? null,
          is_active: true,
          is_owner: true,
        },
        business,
      };
    }

    const worker = await this.prisma.workers.findFirst({
      where: {
        id: userId,
        OR: [{ is_active: true }, { is_active: null }],
        businesses: { is_active: true, is_deleted: false },
      },
      include: { businesses: true },
    });

    if (!worker) {
      throw new NotFoundException('Worker membership not found');
    }

    return {
      membership: {
        business_id: worker.business_id,
        role: worker.role,
        permissions: worker.permissions ?? {},
        store_id: worker.store_id,
        is_active: worker.is_active ?? true,
        is_owner: false,
      },
      business: worker.businesses,
    };
  }
}
