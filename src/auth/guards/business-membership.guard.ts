
import {
  BadRequestException,
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
  InternalServerErrorException,
  Logger,
  UnauthorizedException,
} from '@nestjs/common';
import { HttpException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '@app/common';

interface BusinessMembership {
  id: string;
  role: string;
  is_owner: boolean;
  permissions: unknown;
  [key: string]: unknown;
}

interface AuthenticatedRequest {
  user?: {
    id?: string;
    isAnon?: boolean;
  };
  params?: Record<string, string | undefined>;
  query?: Record<string, unknown>;
  body?: Record<string, unknown>;
  businessMembership?: BusinessMembership;
}

@Injectable()
export class BusinessMembershipGuard implements CanActivate {
  private readonly logger = new Logger(BusinessMembershipGuard.name);

  constructor(private readonly prisma: PrismaService) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context
      .switchToHttp()
      .getRequest<AuthenticatedRequest>();

    const user = request.user;

    // Anonymous users cannot access business-scoped data.
    if (user?.isAnon) {
      throw new UnauthorizedException({
        error: 'Authentication required for business access',
      });
    }

    if (!user?.id) {
      throw new UnauthorizedException({
        error: 'Authentication required for business access',
      });
    }

    const rawBusinessId =
      request.params?.businessId ??
      request.query?.businessId ??
      request.body?.businessId;

    const businessId =
      typeof rawBusinessId === 'string'
        ? rawBusinessId.trim()
        : '';

    if (!businessId) {
      throw new BadRequestException({
        error: 'businessId is required',
      });
    }

    try {
      // 1. Check for an active business_members record.
      const memberships = await this.prisma.$queryRaw<
        BusinessMembership[]
      >`
        SELECT id, role, is_owner, permissions
        FROM business_members
        WHERE user_id = ${user.id}
          AND business_id = ${businessId}
          AND is_active = true
        LIMIT 1
      `;

      const membership = memberships[0];

      if (membership) {
        const role = String(membership.role ?? '')
          .trim()
          .toLowerCase();

        // 2. Restore canonical ownership if the business owner has
        // a stale or reduced role in business_members.
        if (!membership.is_owner && role !== 'owner') {
          const ownedBusinesses = await this.prisma.$queryRaw<
            Array<{ id: string }>
          >`
            SELECT id
            FROM businesses
            WHERE id = ${businessId}
              AND owner_id = ${user.id}
              AND is_active = true
            LIMIT 1
          `;

          if (ownedBusinesses.length > 0) {
            request.businessMembership = {
              ...membership,
              role: 'owner',
              is_owner: true,
            };

            return true;
          }
        }

        request.businessMembership = membership;
        return true;
      }

      // 3. No membership record: check whether the user is the
      // canonical owner of an active business.
      const ownedBusinesses = await this.prisma.$queryRaw<
        BusinessMembership[]
      >`
        SELECT
          id,
          'owner'::text AS role,
          true AS is_owner,
          '{}'::jsonb AS permissions
        FROM businesses
        WHERE id = ${businessId}
          AND owner_id = ${user.id}
          AND is_active = true
        LIMIT 1
      `;

      if (ownedBusinesses.length > 0) {
        request.businessMembership = ownedBusinesses[0];
        return true;
      }

      // 4. Check legacy/imported workers whose access may predate
      // business_members records.
      const workers = await this.prisma.$queryRaw<
        Array<{
          id: string;
          role: string;
          permissions: unknown;
          is_active: boolean | null;
        }>
      >`
        SELECT id, role, permissions, is_active
        FROM workers
        WHERE id = ${user.id}
          AND business_id = ${businessId}
          AND COALESCE(is_active, true) = true
        LIMIT 1
      `;

      const worker = workers[0];

      if (!worker) {
        throw new ForbiddenException({
          error: 'You are not a member of this business',
        });
      }

      request.businessMembership = {
        ...worker,
        is_owner: false,
      };

      return true;
    } catch (error) {
      // Preserve expected HTTP errors rather than incorrectly
      // converting them into a 500 response.
      if (error instanceof HttpException) {
        throw error;
      }

      this.logger.error(
        'Error checking business membership',
        error instanceof Error ? error.stack : String(error),
      );

      throw new InternalServerErrorException({
        error: 'Failed to verify business membership',
      });
    }
  }
}
