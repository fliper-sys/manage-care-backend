
import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { PrismaService } from '@app/common';
import { HospitalityQuotaService } from 'src/hospitality-quota/service/hospitality-quota.service';
import * as bcrypt from 'bcryptjs';
import { WorkerListQueryDto } from '../dto/create-worker.dto';

@Injectable()
export class WorkersService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly quotaService: HospitalityQuotaService,
  ) {}

  private get db(): any {
    return this.prisma as any;
  }

  private removePasswordHash<T extends Record<string, any>>(
    worker: T,
  ) {
    const { password_hash, ...safeWorker } = worker;
    return safeWorker;
  }

  /**
   * Administrative subscription worker limit.
   */
  private async getAdministrativeWorkerLimit(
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
      tier1: 4,
      tier2: 10,
      tier3: 20,
      premium: 50,
      enterprise: null,
    };

    const limit = limits[tier] ?? 4;

    if (limit === null) {
      return null;
    }

    const usage = await this.db.workers.count({
      where: {
        business_id: businessId,
        is_active: true,
      },
    });

    return { limit, usage };
  }

  /**
   * Check administrative and hospitality worker limits.
   */
  private async checkWorkerQuota(
    businessId: string,
  ): Promise<void> {
    const administrativeQuota =
      await this.getAdministrativeWorkerLimit(businessId);

    if (
      administrativeQuota &&
      administrativeQuota.usage >= administrativeQuota.limit
    ) {
      throw new ConflictException({
        error: 'Subscription staff limit reached',
        limit_type: 'workers',
        limit: administrativeQuota.limit,
        current_usage: administrativeQuota.usage,
      });
    }

    // Uses the hospitality quota service used by the other
    // converted hospitality routes.
    await (this.quotaService as any).assertWithinQuota(
      businessId,
      'workers',
    );
  }

  /**
   * GET /api/workers/:businessId
   * List workers with pagination and optional filters.
   */
  async findWorkers(
    businessId: string,
    options: WorkerListQueryDto,
  ) {
    const page = Math.max(1, Number(options.page) || 1);
    const limit = Math.min(
      100,
      Math.max(1, Number(options.limit) || 20),
    );
    const offset = (page - 1) * limit;

    const where: any = {
      business_id: businessId,
    };

    if (options.search) {
      where.OR = [
        {
          full_name: {
            contains: options.search,
            mode: 'insensitive',
          },
        },
        {
          email: {
            contains: options.search,
            mode: 'insensitive',
          },
        },
        {
          phone: {
            contains: options.search,
            mode: 'insensitive',
          },
        },
      ];
    }

    // Preserve the Express behavior: only filter when isActive=true.
    if (options.isActive === 'true') {
      where.is_active = true;
    }

    const [workers, total] = await Promise.all([
      this.db.workers.findMany({
        where,
        orderBy: {
          full_name: 'asc',
        },
        take: limit,
        skip: offset,
      }),
      this.db.workers.count({ where }),
    ]);

    return {
      data: workers.map((worker: any) =>
        this.removePasswordHash(worker),
      ),
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit),
      },
    };
  }

  /**
   * GET /api/workers/:businessId/:id
   * Get one worker.
   */
  async findWorker(
    businessId: string,
    id: string,
  ) {
    const worker = await this.db.workers.findFirst({
      where: {
        id,
        business_id: businessId,
      },
    });

    if (!worker) {
      throw new NotFoundException({
        error: 'Worker not found',
      });
    }

    return this.removePasswordHash(worker);
  }

  /**
   * POST /api/workers/:businessId
   * Create a worker with login credentials.
   */
  async createWorker(
    businessId: string,
    body: any,
  ) {
    const {
      email,
      password,
      full_name,
      phone,
      role,
      store_id,
      permissions,
      pin,
      commission_percentage,
    } = body;

    if (!email || !password || !full_name || !role) {
      throw new BadRequestException({
        error: 'email, password, full_name and role are required',
      });
    }

    const normalizedEmail = String(email).trim().toLowerCase();
    if (String(password).length < 6) {
      throw new BadRequestException({
        error: 'The password must be at least 6 characters',
      });
    }

    // One login per email: an existing account (an owner's profile, or a
    // worker of any business) must not be taken over by creating a worker.
    const [existingProfile, existingWorker] = await Promise.all([
      this.db.profiles.findFirst({
        where: { email: { equals: normalizedEmail, mode: 'insensitive' } },
        select: { id: true },
      }),
      this.db.workers.findFirst({
        where: { email: { equals: normalizedEmail, mode: 'insensitive' } },
        select: { id: true },
      }),
    ]);
    if (existingProfile || existingWorker) {
      throw new ConflictException({
        error: 'An account with this email already exists',
      });
    }

    await this.checkWorkerQuota(businessId);

    const passwordHash = await bcrypt.hash(password, 10);
    const resolvedPermissions = permissions || {};

    const worker = await this.db.$transaction(
      async (tx: any) => {
        const created = await tx.workers.create({
          data: {
            email: normalizedEmail,
            full_name,
            phone: phone || null,
            role,
            business_id: businessId,
            store_id: store_id || null,
            permissions: resolvedPermissions,
            pin: pin || null,
            commission_percentage: commission_percentage ?? 0,
            password_hash: passwordHash,
          },
        });

        // The worker's id is also the id of their login profile and of their
        // membership, so sign-in and access checks find them.
        await tx.profiles.create({
          data: {
            id: created.id,
            email: normalizedEmail,
            full_name,
            phone_number: phone || null,
            password_hash: passwordHash,
            pin: pin || null,
            current_business_id: businessId,
          },
        });
        await tx.business_members.create({
          data: {
            user_id: created.id,
            business_id: businessId,
            role,
            is_owner: false,
            is_active: true,
            permissions: resolvedPermissions,
            store_id: store_id || null,
          },
        });
        return created;
      },
      { maxWait: 10000, timeout: 20000 },
    );

    return this.removePasswordHash(worker);
  }

  /**
   * PUT /api/workers/:businessId/:id
   * Update worker and synchronize related records.
   */
  async updateWorker(
    businessId: string,
    id: string,
    body: any,
  ) {
    const {
      email,
      full_name,
      phone,
      role,
      store_id,
      permissions,
      pin,
      is_active,
      password,
      commission_percentage,
    } = body;

    const data: any = {};

    if (email !== undefined) {
      data.email = email;
    }

    if (full_name !== undefined) {
      data.full_name = full_name;
    }

    if (phone !== undefined) {
      data.phone = phone;
    }

    if (role !== undefined) {
      data.role = role;
    }

    if (store_id !== undefined) {
      data.store_id = store_id;
    }

    if (permissions !== undefined) {
      data.permissions = permissions;
    }

    if (pin !== undefined) {
      data.pin = pin;
    }

    if (is_active !== undefined) {
      data.is_active = is_active;
    }

    if (commission_percentage !== undefined) {
      data.commission_percentage = commission_percentage;
    }

    // Owner-initiated password reset.
    let passwordHash: string | undefined;

    if (password) {
      passwordHash = await bcrypt.hash(password, 10);
      data.password_hash = passwordHash;
    }

    if (Object.keys(data).length === 0) {
      throw new BadRequestException({
        error: 'No fields to update',
      });
    }

    data.updated_at = new Date();

    const updatedWorker = await this.db.$transaction(
      async (tx: any) => {
        const updateResult = await tx.workers.updateMany({
          where: {
            id,
            business_id: businessId,
          },
          data,
        });

        if (updateResult.count === 0) {
          throw new NotFoundException({
            error: 'Worker not found',
          });
        }

        const workerRow = await tx.workers.findFirst({
          where: {
            id,
            business_id: businessId,
          },
        });

        if (!workerRow) {
          throw new NotFoundException({
            error: 'Worker not found',
          });
        }

        // Synchronize the worker's password with profiles.
        if (passwordHash) {
          await tx.profiles.updateMany({
            where: { id },
            data: {
              password_hash: passwordHash,
              updated_at: new Date(),
            },
          });
        }

        // Synchronize profile details.
        if (full_name !== undefined) {
          await tx.profiles.updateMany({
            where: { id },
            data: {
              full_name,
              updated_at: new Date(),
            },
          });
        }

        if (phone !== undefined) {
          await tx.profiles.updateMany({
            where: { id },
            data: {
              phone_number: phone,
              updated_at: new Date(),
            },
          });
        }

        // Membership/session data must be synchronized whenever
        // access-related worker properties change.
        const membershipChanged =
          is_active !== undefined ||
          role !== undefined ||
          permissions !== undefined ||
          store_id !== undefined;

        if (membershipChanged) {
          await tx.profiles.upsert({
            where: { id },
            create: {
              id,
              full_name: workerRow.full_name,
              phone_number: workerRow.phone,
            },
            update: {
              full_name: workerRow.full_name,
              phone_number: workerRow.phone,
              updated_at: new Date(),
            },
          });

          const membershipData = {
            role: role !== undefined ? role : workerRow.role,
            is_active:
              is_active !== undefined
                ? is_active
                : workerRow.is_active,
            permissions:
              permissions !== undefined
                ? permissions
                : workerRow.permissions || {},
            store_id:
              store_id !== undefined
                ? store_id
                : workerRow.store_id,
          };

          await tx.business_members.upsert({
            where: {
              user_id_business_id: {
                user_id: id,
                business_id: businessId,
              },
            },
            create: {
              user_id: id,
              business_id: businessId,
              role: membershipData.role,
              is_owner: false,
              is_active: membershipData.is_active,
              permissions: membershipData.permissions,
              store_id: membershipData.store_id,
            },
            update: {
              role: membershipData.role,
              is_active: membershipData.is_active,
              permissions: membershipData.permissions,
              store_id: membershipData.store_id,
              updated_at: new Date(),
            },
          });
        }

        return workerRow;
      },
      {
        maxWait: 10000,
        timeout: 20000,
      },
    );

    return this.removePasswordHash(updatedWorker);
  }

  /**
   * DELETE /api/workers/:businessId/:id
   * Delete worker and deactivate business membership.
   */
  async deleteWorker(
    businessId: string,
    id: string,
  ) {
    await this.db.$transaction(
      async (tx: any) => {
        const result = await tx.workers.deleteMany({
          where: {
            id,
            business_id: businessId,
          },
        });

        if (result.count === 0) {
          throw new NotFoundException({
            error: 'Worker not found',
          });
        }

        await tx.business_members.updateMany({
          where: {
            user_id: id,
            business_id: businessId,
          },
          data: {
            is_active: false,
            updated_at: new Date(),
          },
        });

        // "Delete completely": once the person has no other active access and
        // owns no business, their login stops working too.
        const [otherAccess, owned] = await Promise.all([
          tx.business_members.count({
            where: { user_id: id, is_active: true },
          }),
          tx.businesses.count({ where: { owner_id: id } }),
        ]);
        if (otherAccess === 0 && owned === 0) {
          await tx.profiles.updateMany({
            where: { id },
            data: { is_active: false, updated_at: new Date() },
          });
        }
      },
      {
        maxWait: 10000,
        timeout: 20000,
      },
    );

    return {
      message: 'Worker deleted',
      id,
    };
  }
}
