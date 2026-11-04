import {
  Injectable,
  NotFoundException,
  ForbiddenException,
  BadRequestException,
  ConflictException,
  ServiceUnavailableException,

} from '@nestjs/common';
import * as crypto from 'crypto';

import { PrismaService } from '@app/common';
import {
  CLIENT_SELECT,
  DASHBOARD_DUE_ITEMS,
  ENTITLEMENT_CACHE_MAX,
  ENTITLEMENT_TTL_MS,
  FOLDER_LIST_CAP,
  GIB,
  GRACE_DAYS,
  MAX_STORED_FILE_URL_LENGTH,
  PLAN_ID_RE,
  TIER_LIMITS,
  TASK_STATUSES,
} from '../constants/administrative.constants';

import {
  AdministrativeHttpException,
  computeNextDue,
  decryptCredentials,
  encryptCredentials,
  getUserId,
  hashAccessPasscode,
  intInRange,
  isManager,
  limitError,
  oneOf,
  optionalText,
  optionalUuid,
  paged,
  parseDateTime,
  requireManager,
  requireText,
  requireUuid,
  serializeDocument,
  serializeInvoice,
  serializeUsage,
  verifyAccessPasscode,
} from '../constants/administrative.helpers';

@Injectable()
export class AdministrativeService {
  private readonly entitlementCache = new Map<string, any>();

  constructor(private readonly prisma: PrismaService) {}

  private get db(): any {
    return this.prisma as any;
  }

  invalidateEntitlement(businessId?: string) {
    if (businessId) this.entitlementCache.delete(businessId);
    else this.entitlementCache.clear();
  }

  private async loadEntitlement(businessId: string) {
    const biz = await this.db.businesses.findUnique({
      where: { id: businessId },
      select: {
        business_type: true,
        subscription_family: true,
        subscription_plan: true,
        subscription_tier: true,
        subscription_end_date: true,
        is_subscription_active: true,
        is_active: true,
        is_deleted: true,
        is_restricted: true,
      },
    });

    if (!biz || biz.is_deleted || biz.is_active === false) {
      return { error: [404, 'Business not found'] };
    }

    if (
      biz.business_type !== 'administrative' &&
      biz.subscription_family !== 'administrative'
    ) {
      return {
        error: [
          403,
          'Administrative Services is not enabled for this business',
        ],
      };
    }

    if (biz.is_restricted) {
      return { error: [403, 'This business is restricted'] };
    }

    const planMatch = PLAN_ID_RE.exec(
      String(biz.subscription_plan || ''),
    );

    const tier = planMatch
      ? planMatch[1]
      : String(biz.subscription_tier || '').toLowerCase();

    const limits = (TIER_LIMITS as any)[tier];
    const end = biz.subscription_end_date;

    const live =
      biz.is_subscription_active === true &&
      (!end ||
        end.getTime() + GRACE_DAYS * 24 * 60 * 60 * 1000 >
          Date.now());

    if (!limits || !live) {
      return {
        error: [
          402,
          'No active administrative subscription for this business',
        ],
      };
    }

    return {
      value: {
        tier,
        expiresAt: end,
        ...limits,
      },
    };
  }

  async getEntitlement(businessId: string) {
    const now = Date.now();
    const cached = this.entitlementCache.get(businessId);

    let result: any;

    if (cached && now - cached.at < ENTITLEMENT_TTL_MS) {
      result = cached.result;
    } else {
      result = await this.loadEntitlement(businessId);

      if (this.entitlementCache.size >= ENTITLEMENT_CACHE_MAX) {
        this.entitlementCache.clear();
      }

      this.entitlementCache.set(businessId, {
        result,
        at: now,
      });
    }

    const value = result.value;

    if (
      value?.expiresAt &&
      value.expiresAt.getTime() +
        GRACE_DAYS * 24 * 60 * 60 * 1000 <=
        now
    ) {
      return {
        error: [
          402,
          'No active administrative subscription for this business',
        ],
      };
    }

    return result;
  }

  async assertEntitlement(businessId: string) {
    const { value, error } = await this.getEntitlement(businessId);

    if (error) {
      throw new AdministrativeHttpException(error[0], error[1]);
    }

    return value;
  }

  private async ensureUsageRow(tx: any, businessId: string) {
    await tx.administrativeUsage.upsert({
      where: { businessId },
      create: { businessId },
      update: {},
    });
  }

  private async takeClientSlot(
    tx: any,
    businessId: string,
    limit: number | null,
  ) {
    await this.ensureUsageRow(tx, businessId);

    const result = await tx.administrativeUsage.updateMany({
      where:
        limit == null
          ? { businessId }
          : { businessId, clientCount: { lt: limit } },
      data: { clientCount: { increment: 1 } },
    });

    if (result.count === 0) {
      const usage = await tx.administrativeUsage.findUnique({
        where: { businessId },
      });

      throw limitError(
        'clients',
        limit,
        usage ? usage.clientCount : 0,
      );
    }
  }

  private async releaseClientSlot(tx: any, businessId: string) {
    await tx.administrativeUsage.updateMany({
      where: { businessId, clientCount: { gt: 0 } },
      data: { clientCount: { decrement: 1 } },
    });
  }

  private async takeStorage(
    tx: any,
    businessId: string,
    bytes: bigint,
    limitGb: number | null,
  ) {
    if (bytes === 0n) return;

    await this.ensureUsageRow(tx, businessId);

    const where =
      limitGb == null
        ? { businessId }
        : {
            businessId,
            storageBytes: {
              lte: BigInt(limitGb) * GIB - bytes,
            },
          };

    const result = await tx.administrativeUsage.updateMany({
      where,
      data: { storageBytes: { increment: bytes } },
    });

    if (result.count === 0) {
      const usage = await tx.administrativeUsage.findUnique({
        where: { businessId },
      });

      throw limitError(
        'storage',
        limitGb == null ? null : BigInt(limitGb) * GIB,
        usage ? usage.storageBytes : 0n,
      );
    }
  }

  private logActivity(
    tx: any,
    data: {
      businessId: string;
      clientId?: string | null;
      actorId?: string | null;
      action: string;
      entityType: string;
      entityId?: string | null;
      metadata?: Record<string, any>;
    },
  ) {
    return tx.administrativeActivityLog.create({
      data: {
        businessId: data.businessId,
        clientId: data.clientId || null,
        actorId: data.actorId || null,
        action: data.action,
        entityType: data.entityType,
        entityId: data.entityId || null,
        metadata: data.metadata || {},
      },
    });
  }

  private async loadClient(
    req: any,
    clientId: string,
    options: { allowArchived?: boolean } = {},
  ) {
    const where: any = {
      id: clientId,
      businessId: req.params.businessId,
    };

    if (!options.allowArchived) where.archivedAt = null;

    if (!isManager(req)) {
      where.workers = {
        some: { workerId: getUserId(req) },
      };
    }

    const client = await this.db.administrativeClient.findFirst({
      where,
      select: CLIENT_SELECT,
    });

    if (!client) throw new NotFoundException('Client not found');

    return client;
  }

  private async requireWorkerInBusiness(
    businessId: string,
    workerId: string,
  ) {
    const worker = await this.db.workers.findFirst({
      where: {
        id: workerId,
        business_id: businessId,
        is_active: true,
      },
      select: { id: true },
    });

    if (!worker) {
      throw new NotFoundException(
        'Worker not found in this business',
      );
    }
  }

  // Used by the controller after the membership guard has run.
  async dashboard(req: any) {
    const { businessId } = req.params;
    const manager = isManager(req);
    const assignee = manager ? null : getUserId(req);

    const [
      usage,
      staffCount,
      clientCount,
      financialTotals,
      obligationBuckets,
      taskBuckets,
      dueSoon,
    ] = await Promise.all([
      this.db.administrativeUsage.findUnique({
        where: { businessId },
      }),

      this.db.workers.count({
        where: { business_id: businessId, is_active: true },
      }),

      this.db.administrativeClient.count({
        where: { businessId, archivedAt: null },
      }),

      this.db.administrativeFinancialEntry.groupBy({
        by: ['entryType'],
        where: { businessId },
        _sum: { amount: true },
      }),

      this.db.$queryRaw`
        SELECT
          COUNT(*) FILTER (WHERE next_due_at < now())::int AS "overdue",
          COUNT(*) FILTER (
            WHERE next_due_at >= now()
            AND next_due_at < now() + interval '1 day'
          )::int AS "dueWithin24h",
          COUNT(*) FILTER (
            WHERE next_due_at >= now()
            AND next_due_at < now() + interval '3 days'
          )::int AS "dueWithin3d",
          COUNT(*) FILTER (
            WHERE next_due_at >= now()
            AND next_due_at < now() + interval '7 days'
          )::int AS "dueWithin7d"
        FROM administrative_obligations
        WHERE business_id = ${businessId}::uuid
          AND is_active
          AND next_due_at < now() + interval '7 days'
          AND (
            ${assignee}::uuid IS NULL
            OR assigned_to = ${assignee}::uuid
          )
      `,

      this.db.$queryRaw`
        SELECT
          COUNT(*) FILTER (
            WHERE status = 'submitted'
          )::int AS "awaitingReview",
          COUNT(*) FILTER (
            WHERE status IN ('assigned', 'in_progress')
            AND due_at < now()
          )::int AS "overdue",
          COUNT(*) FILTER (
            WHERE status IN ('assigned', 'in_progress')
            AND due_at >= now()
            AND due_at < now() + interval '3 days'
          )::int AS "dueSoon"
        FROM administrative_tasks
        WHERE business_id = ${businessId}::uuid
          AND status <> 'approved'
          AND (
            ${assignee}::uuid IS NULL
            OR assigned_to = ${assignee}::uuid
          )
      `,

      this.db.administrativeObligation.findMany({
        where: {
          businessId,
          isActive: true,
          ...(assignee ? { assignedTo: assignee } : {}),
        },
        orderBy: { nextDueAt: 'asc' },
        take: DASHBOARD_DUE_ITEMS,
        select: {
          id: true,
          clientId: true,
          title: true,
          nextDueAt: true,
          recurrenceType: true,
          assignedTo: true,
        },
      }),
    ]);

    const financial = Object.fromEntries(
      financialTotals.map((row: any) => [
        row.entryType,
        Number(row._sum.amount ?? 0),
      ]),
    );

    const entitlement = req.entitlement;
    const serializedUsage = serializeUsage(usage);

    return {
      data: {
        subscription: {
          tier: entitlement.tier,
          expiresAt: entitlement.expiresAt,
        },
        metrics: {
          revenue: financial.revenue ?? 0,
          expenses: financial.expense ?? 0,
          clients: clientCount,
          staff: staffCount,
        },
        usage: {
          storage: {
            usedBytes: serializedUsage.storageBytes,
            limitGb: entitlement.storageGb,
          },
          clients: {
            used: serializedUsage.clientCount,
            limit: entitlement.clientLimit,
          },
          staff: {
            used: staffCount,
            limit: entitlement.staffLimit,
          },
        },
        obligations: {
          ...obligationBuckets[0],
          next: dueSoon,
        },
        tasks: taskBuckets[0],
      },
    };
  }

  async listClients(req: any) {
    const { businessId } = req.params;
    const pagination = req.pagination;

    const where: any = { businessId };

    const status =
      req.query.status === undefined
        ? 'active'
        : oneOf(
            String(req.query.status),
            ['active', 'archived', 'all'] as const,
            'status',
          );

    if (status === 'active') where.archivedAt = null;
    if (status === 'archived') where.archivedAt = { not: null };

    if (!isManager(req)) {
      where.workers = { some: { workerId: getUserId(req) } };
    } else if (req.query.workerId !== undefined) {
      where.workers = {
        some: {
          workerId: requireUuid(
            String(req.query.workerId),
            'workerId',
          ),
        },
      };
    }

    if (typeof req.query.q === 'string' && req.query.q.trim()) {
      const q = req.query.q.trim().slice(0, 100);

      where.OR = [
        { name: { contains: q, mode: 'insensitive' } },
        { companyName: { contains: q, mode: 'insensitive' } },
        { location: { contains: q, mode: 'insensitive' } },
      ];
    }

    if (
      typeof req.query.location === 'string' &&
      req.query.location.trim()
    ) {
      where.location = {
        contains: req.query.location.trim().slice(0, 100),
        mode: 'insensitive',
      };
    }

    const rows = await this.db.administrativeClient.findMany({
      where,
      select: {
        ...CLIENT_SELECT,
        _count: {
          select: { workers: true, documents: true },
        },
      },
      orderBy: { name: 'asc' },
      take: pagination.limit + 1,
      skip: pagination.offset,
    });

    return paged(rows, pagination);
  }

  async staffing(req: any) {
    requireManager(req);

    const { businessId } = req.params;

    const workers = await this.db.workers.findMany({
      where: { business_id: businessId },
      select: {
        id: true,
        full_name: true,
        email: true,
        phone: true,
        role: true,
        is_active: true,
      },
      orderBy: { full_name: 'asc' },
    });

    const workerIds = workers.map((worker: any) => worker.id);

    if (workerIds.length === 0) return { data: [] };

    const [links, tasks] = await Promise.all([
      this.db.administrativeClientWorker.findMany({
        where: { workerId: { in: workerIds } },
        select: { workerId: true, clientId: true },
      }),

      this.db.administrativeTask.findMany({
        where: {
          businessId,
          assignedTo: { in: workerIds },
          status: {
            in: ['assigned', 'in_progress', 'submitted'],
          },
        },
        select: { assignedTo: true },
      }),
    ]);

    const clientsByWorker = new Map<string, Set<string>>();

    for (const link of links) {
      const ids = clientsByWorker.get(link.workerId) || new Set();
      ids.add(link.clientId);
      clientsByWorker.set(link.workerId, ids);
    }

    const tasksByWorker = new Map<string, number>();

    for (const task of tasks) {
      if (task.assignedTo) {
        tasksByWorker.set(
          task.assignedTo,
          (tasksByWorker.get(task.assignedTo) || 0) + 1,
        );
      }
    }

    return {
      data: workers.map((worker: any) => {
        const ids = clientsByWorker.get(worker.id) || new Set();

        return {
          ...worker,
          assigned_client_ids: [...ids],
          assigned_client_count: ids.size,
          open_task_count: tasksByWorker.get(worker.id) || 0,
        };
      }),
    };
  }

  async calendar(req: any) {
    const { businessId } = req.params;
    const from = parseDateTime(String(req.query.from ?? ''), 'from');
    const to = parseDateTime(String(req.query.to ?? ''), 'to');

    if (to <= from) {
      throw new BadRequestException('to must be after from');
    }

    const workerScope = isManager(req)
      ? {}
      : { assignedTo: getUserId(req) };

    const eventScope = isManager(req)
      ? {}
      : { createdBy: getUserId(req) };

    const [tasks, obligations, events] = await Promise.all([
      this.db.administrativeTask.findMany({
        where: {
          businessId,
          dueAt: { gte: from, lt: to },
          ...workerScope,
        },
        select: {
          id: true,
          title: true,
          dueAt: true,
          status: true,
          clientId: true,
          client: { select: { name: true } },
        },
        orderBy: { dueAt: 'asc' },
        take: 500,
      }),

      this.db.administrativeObligation.findMany({
        where: {
          businessId,
          isActive: true,
          nextDueAt: { gte: from, lt: to },
          ...workerScope,
        },
        select: {
          id: true,
          title: true,
          nextDueAt: true,
          clientId: true,
          client: { select: { name: true } },
        },
        orderBy: { nextDueAt: 'asc' },
        take: 500,
      }),

      this.db.administrativeCalendarEvent.findMany({
        where: {
          businessId,
          startsAt: { gte: from, lt: to },
          ...eventScope,
        },
        select: {
          id: true,
          title: true,
          description: true,
          startsAt: true,
          clientId: true,
          client: { select: { name: true } },
        },
        orderBy: { startsAt: 'asc' },
        take: 500,
      }),
    ]);

    return {
      data: [
        ...tasks.map((task: any) => ({
          event_type: 'task',
          id: task.id,
          title: task.title,
          starts_at: task.dueAt,
          status: task.status,
          client_id: task.clientId,
          client_name: task.client?.name,
        })),
        ...obligations.map((obligation: any) => ({
          event_type: 'obligation',
          id: obligation.id,
          title: obligation.title,
          starts_at: obligation.nextDueAt,
          client_id: obligation.clientId,
          client_name: obligation.client?.name,
        })),
        ...events.map((event: any) => ({
          event_type: 'event',
          id: event.id,
          title: event.title,
          description: event.description,
          starts_at: event.startsAt,
          client_id: event.clientId,
          client_name: event.client?.name,
        })),
      ],
    };
  }

  async createCalendarEvent(req: any) {
    const { businessId } = req.params;
    const body = req.body || {};
    const clientId = optionalUuid(body.clientId, 'clientId');

    if (clientId) await this.loadClient(req, clientId);

    const created = await this.db.$transaction(async (tx: any) => {
      const event = await tx.administrativeCalendarEvent.create({
        data: {
          businessId,
          clientId,
          title: requireText(body.title, 'title'),
          description: optionalText(
            body.description,
            'description',
            2000,
          ),
          startsAt: parseDateTime(body.startsAt, 'startsAt'),
          createdBy: getUserId(req),
        },
      });

      await this.logActivity(tx, {
        businessId,
        clientId,
        actorId: getUserId(req),
        action: 'calendar_event.created',
        entityType: 'calendar_event',
        entityId: event.id,
      });

      return event;
    });

    return { data: created };
  }

  async createClient(req: any) {
    requireManager(req);

    const { businessId } = req.params;
    const body = req.body || {};

    const data = {
      name: requireText(body.name, 'name'),
      companyName: optionalText(body.companyName, 'companyName'),
      location: optionalText(body.location, 'location'),
      contactAddress: optionalText(
        body.contactAddress,
        'contactAddress',
        500,
      ),
    };

    const client = await this.db.$transaction(async (tx: any) => {
      await this.takeClientSlot(
        tx,
        businessId,
        req.entitlement.clientLimit,
      );

      const created = await tx.administrativeClient.create({
        data: {
          businessId,
          createdBy: getUserId(req),
          ...data,
        },
        select: CLIENT_SELECT,
      });

      await this.logActivity(tx, {
        businessId,
        clientId: created.id,
        actorId: getUserId(req),
        action: 'client.created',
        entityType: 'client',
        entityId: created.id,
      });

      return created;
    });

    return { data: client };
  }

  async getClient(req: any) {
    const client = await this.loadClient(
      req,
      req.params.clientId,
      { allowArchived: true },
    );

    const workers =
      await this.db.administrativeClientWorker.findMany({
        where: { clientId: client.id },
        select: {
          workerId: true,
          assignedAt: true,
          worker: {
            select: {
              full_name: true,
              role: true,
              is_active: true,
            },
          },
        },
      });

    return { data: { ...client, workers } };
  }

  async getClientSecurity(req: any) {
    requireManager(req);

    const { businessId, clientId } = req.params;

    await this.loadClient(req, clientId, { allowArchived: true });

    const client =
      await this.db.administrativeClient.findFirst({
        where: { id: clientId, businessId },
        select: {
          revenueAccessPinHash: true,
          portalCredentials: true,
        },
      });

    const credentials = client.portalCredentials;

    return {
      data: {
        hasPasscode: Boolean(client.revenueAccessPinHash),
        hasCredentials: Boolean(
          credentials &&
            credentials.version === 1 &&
            credentials.ciphertext,
        ),
      },
    };
  }

  async rotateClientPasscode(req: any) {
    requireManager(req);

    const { businessId, clientId } = req.params;

    await this.loadClient(req, clientId, { allowArchived: true });

    const passcode = String(
      crypto.randomInt(0, 1_000_000),
    ).padStart(6, '0');

    await this.db.$transaction(async (tx: any) => {
      await tx.administrativeClient.updateMany({
        where: { id: clientId, businessId },
        data: {
          revenueAccessPinHash: hashAccessPasscode(passcode),
          updatedAt: new Date(),
        },
      });

      await this.logActivity(tx, {
        businessId,
        clientId,
        actorId: getUserId(req),
        action: 'client.passcode_rotated',
        entityType: 'client',
        entityId: clientId,
      });
    });

    return { data: { passcode } };
  }

  async updateClientCredentials(req: any) {
    requireManager(req);

    const { businessId, clientId } = req.params;

    await this.loadClient(req, clientId, { allowArchived: true });

    const input = (req.body || {}).credentials;

    if (!Array.isArray(input) || input.length > 100) {
      throw new BadRequestException(
        'credentials must be an array with at most 100 entries',
      );
    }

    const credentials = input.map((item: any, index: number) => ({
      id:
        optionalText(item.id, `credentials[${index}].id`, 80) ||
        crypto.randomUUID(),
      portal: requireText(
        item.portal,
        `credentials[${index}].portal`,
        120,
      ),
      username: requireText(
        item.username,
        `credentials[${index}].username`,
        254,
      ),
      password: requireText(
        item.password,
        `credentials[${index}].password`,
        1000,
      ),
      notes: optionalText(
        item.notes,
        `credentials[${index}].notes`,
        1000,
      ),
    }));

    const encrypted = encryptCredentials(credentials);

    await this.db.$transaction(async (tx: any) => {
      await tx.administrativeClient.updateMany({
        where: { id: clientId, businessId },
        data: {
          portalCredentials: encrypted,
          updatedAt: new Date(),
        },
      });

      await this.logActivity(tx, {
        businessId,
        clientId,
        actorId: getUserId(req),
        action: 'client.credentials_updated',
        entityType: 'client',
        entityId: clientId,
        metadata: { credentialCount: credentials.length },
      });
    });

    return {
      data: {
        saved: true,
        credentialCount: credentials.length,
      },
    };
  }

  async revealClientCredentials(req: any) {
    requireManager(req);

    const { businessId, clientId } = req.params;

    await this.loadClient(req, clientId, { allowArchived: true });

    const passcode = requireText(
      (req.body || {}).passcode,
      'passcode',
      6,
    );

    if (!/^\d{6}$/.test(passcode)) {
      throw new BadRequestException(
        'passcode must contain exactly six digits',
      );
    }

    const client = await this.db.administrativeClient.findFirst({
      where: { id: clientId, businessId },
      select: {
        revenueAccessPinHash: true,
        portalCredentials: true,
      },
    });

    if (
      !verifyAccessPasscode(
        passcode,
        client.revenueAccessPinHash,
      )
    ) {
      await this.logActivity(this.db, {
        businessId,
        clientId,
        actorId: getUserId(req),
        action: 'client.credentials_reveal_failed',
        entityType: 'client',
        entityId: clientId,
      });

      throw new ForbiddenException('Passcode is incorrect');
    }

    const credentials =
      Array.isArray(client.portalCredentials) &&
      client.portalCredentials.length === 0
        ? []
        : decryptCredentials(client.portalCredentials);

    await this.logActivity(this.db, {
      businessId,
      clientId,
      actorId: getUserId(req),
      action: 'client.credentials_revealed',
      entityType: 'client',
      entityId: clientId,
      metadata: { credentialCount: credentials.length },
    });

    return { data: { credentials } };
  }

  async updateClient(req: any) {
    requireManager(req);

    const { businessId, clientId } = req.params;
    const body = req.body || {};
    const data: any = {};

    if (body.name !== undefined) {
      data.name = requireText(body.name, 'name');
    }
    if (body.companyName !== undefined) {
      data.companyName = optionalText(
        body.companyName,
        'companyName',
      );
    }
    if (body.location !== undefined) {
      data.location = optionalText(body.location, 'location');
    }
    if (body.contactAddress !== undefined) {
      data.contactAddress = optionalText(
        body.contactAddress,
        'contactAddress',
        500,
      );
    }

    if (Object.keys(data).length === 0) {
      throw new BadRequestException('No valid fields supplied');
    }

    const client = await this.db.$transaction(async (tx: any) => {
      const result = await tx.administrativeClient.updateMany({
        where: { id: clientId, businessId },
        data: { ...data, updatedAt: new Date() },
      });

      if (result.count === 0) {
        throw new NotFoundException('Client not found');
      }

      await this.logActivity(tx, {
        businessId,
        clientId,
        actorId: getUserId(req),
        action: 'client.updated',
        entityType: 'client',
        entityId: clientId,
        metadata: { fields: Object.keys(data) },
      });

      return tx.administrativeClient.findFirst({
        where: { id: clientId, businessId },
        select: CLIENT_SELECT,
      });
    });

    return { data: client };
  }

  async archiveClient(req: any) {
    requireManager(req);

    const { businessId, clientId } = req.params;

    await this.db.$transaction(async (tx: any) => {
      const result = await tx.administrativeClient.updateMany({
        where: {
          id: clientId,
          businessId,
          archivedAt: null,
        },
        data: { archivedAt: new Date() },
      });

      if (result.count === 0) {
        throw new NotFoundException(
          'Client not found or already archived',
        );
      }

      await this.releaseClientSlot(tx, businessId);

      await this.logActivity(tx, {
        businessId,
        clientId,
        actorId: getUserId(req),
        action: 'client.archived',
        entityType: 'client',
        entityId: clientId,
      });
    });

    return { data: { id: clientId, archived: true } };
  }

  async restoreClient(req: any) {
    requireManager(req);

    const { businessId, clientId } = req.params;

    await this.db.$transaction(async (tx: any) => {
      const result = await tx.administrativeClient.updateMany({
        where: {
          id: clientId,
          businessId,
          archivedAt: { not: null },
        },
        data: { archivedAt: null },
      });

      if (result.count === 0) {
        throw new NotFoundException('Archived client not found');
      }

      await this.takeClientSlot(
        tx,
        businessId,
        req.entitlement.clientLimit,
      );

      await this.logActivity(tx, {
        businessId,
        clientId,
        actorId: getUserId(req),
        action: 'client.restored',
        entityType: 'client',
        entityId: clientId,
      });
    });

    return { data: { id: clientId, archived: false } };
  }

  async assignWorker(req: any) {
    requireManager(req);

    const { businessId, clientId, workerId } = req.params;

    await this.loadClient(req, clientId);
    await this.requireWorkerInBusiness(businessId, workerId);

    await this.db.$transaction(async (tx: any) => {
      await tx.administrativeClientWorker.upsert({
        where: {
          clientId_workerId: { clientId, workerId },
        },
        create: {
          clientId,
          workerId,
          assignedBy: getUserId(req),
        },
        update: {},
      });

      await this.logActivity(tx, {
        businessId,
        clientId,
        actorId: getUserId(req),
        action: 'client.worker_assigned',
        entityType: 'client',
        entityId: clientId,
        metadata: { workerId },
      });
    });

    return { data: { clientId, workerId, assigned: true } };
  }

  async unassignWorker(req: any) {
    requireManager(req);

    const { businessId, clientId, workerId } = req.params;

    await this.loadClient(req, clientId, { allowArchived: true });

    const removed = await this.db.$transaction(async (tx: any) => {
      const result =
        await tx.administrativeClientWorker.deleteMany({
          where: { clientId, workerId },
        });

      if (result.count > 0) {
        await this.logActivity(tx, {
          businessId,
          clientId,
          actorId: getUserId(req),
          action: 'client.worker_unassigned',
          entityType: 'client',
          entityId: clientId,
          metadata: { workerId },
        });
      }

      return result.count;
    });

    return {
      data: {
        clientId,
        workerId,
        assigned: false,
        removed,
      },
    };
  }

  async listFolders(req: any) {
    const { businessId, clientId } = req.params;

    await this.loadClient(req, clientId, {
      allowArchived: true,
    });

    const rows =
      await this.db.administrativeDocumentFolder.findMany({
        where: { businessId, clientId },
        orderBy: { name: 'asc' },
        take: FOLDER_LIST_CAP + 1,
        select: {
          id: true,
          clientId: true,
          name: true,
          createdAt: true,
          _count: { select: { documents: true } },
        },
      });

    return {
      data: rows
        .slice(0, FOLDER_LIST_CAP)
        .map(({ _count, ...folder }: any) => ({
          ...folder,
          document_count: _count.documents,
        })),
      hasMore: rows.length > FOLDER_LIST_CAP,
    };
  }

  async createFolder(req: any) {
    requireManager(req);

    const { businessId, clientId } = req.params;
    const name = requireText(
      (req.body || {}).name,
      'name',
      120,
    );

    await this.loadClient(req, clientId);

    const folder = await this.db.$transaction(async (tx: any) => {
      const created =
        await tx.administrativeDocumentFolder.create({
          data: {
            businessId,
            clientId,
            name,
            createdBy: getUserId(req),
          },
          select: {
            id: true,
            clientId: true,
            name: true,
            createdAt: true,
          },
        });

      await this.logActivity(tx, {
        businessId,
        clientId,
        actorId: getUserId(req),
        action: 'folder.created',
        entityType: 'folder',
        entityId: created.id,
      });

      return created;
    });

    return { data: folder };
  }

  async listDocuments(req: any) {
    const { businessId, clientId } = req.params;
    const pagination = req.pagination;

    await this.loadClient(req, clientId, {
      allowArchived: true,
    });

    const where: any = { businessId, clientId };

    if (req.query.folderId !== undefined) {
      where.folderId =
        req.query.folderId === 'none'
          ? null
          : requireUuid(
              String(req.query.folderId),
              'folderId',
            );
    }

    if (req.query.status !== undefined) {
      where.status = oneOf(
        String(req.query.status),
        ['stored', ...TASK_STATUSES] as const,
        'status',
      );
    }

    if (typeof req.query.q === 'string' && req.query.q.trim()) {
      where.fileName = {
        contains: req.query.q.trim().slice(0, 100),
        mode: 'insensitive',
      };
    }

    const rows = await this.db.administrativeDocument.findMany({
      where,
      include: { folder: { select: { name: true } } },
      orderBy: { createdAt: 'desc' },
      take: pagination.limit + 1,
      skip: pagination.offset,
    });

    const result = paged(rows, pagination);
    result.data = result.data.map(serializeDocument);

    return result;
  }

  async createDocument(req: any) {
    const { businessId, clientId } = req.params;
    const body = req.body || {};

    const fileName = requireText(
      body.fileName,
      'fileName',
      255,
    );

    const fileUrl = requireText(
      body.fileUrl,
      'fileUrl',
      MAX_STORED_FILE_URL_LENGTH,
    );

    const mimeType = optionalText(
      body.mimeType,
      'mimeType',
      127,
    );

    const size =
      body.fileSizeBytes === undefined ||
      body.fileSizeBytes === null
        ? 0
        : intInRange(
            body.fileSizeBytes,
            'fileSizeBytes',
            0,
            Number.MAX_SAFE_INTEGER,
          );

    const folderId = optionalUuid(
      body.folderId,
      'folderId',
    );

    await this.loadClient(req, clientId);

    if (folderId) {
      const folder =
        await this.db.administrativeDocumentFolder.findFirst({
          where: { id: folderId, clientId, businessId },
          select: { id: true },
        });

      if (!folder) {
        throw new NotFoundException(
          'Folder not found for this client',
        );
      }
    }

    const document = await this.db.$transaction(
      async (tx: any) => {
        await this.takeStorage(
          tx,
          businessId,
          BigInt(size),
          req.entitlement.storageGb,
        );

        const created =
          await tx.administrativeDocument.create({
            data: {
              businessId,
              clientId,
              folderId,
              fileName,
              fileUrl,
              fileSizeBytes: BigInt(size),
              mimeType,
              uploadedBy: getUserId(req),
            },
          });

        await this.logActivity(tx, {
          businessId,
          clientId,
          actorId: getUserId(req),
          action: 'document.uploaded',
          entityType: 'document',
          entityId: created.id,
          metadata: { fileName, size },
        });

        return created;
      },
    );

    return { data: serializeDocument(document) };
  }
  // Add inside AdministrativeService

async getDocumentVersions(req: any, businessId: string, documentId: string) {
  const document = await this.prisma.administrativeDocument.findFirst({
    where: { id: documentId, businessId },
    select: { id: true, clientId: true },
  });

  if (!document) throw new NotFoundException('Document not found');

  await this.loadClient(req, document.clientId, { allowArchived: true });

  const rows = await this.prisma.administrativeDocumentVersion.findMany({
    where: { businessId, documentId },
    orderBy: { versionNumber: 'desc' },
    take: 200,
  });

  return { data: rows.map((row: any) => this.serializeDocument(row)) };
}

async createDocumentVersion(
  req: any,
  businessId: string,
  documentId: string,
  body: any,
) {
  this.requireManager(req);

  const document = await this.prisma.administrativeDocument.findFirst({
    where: { id: documentId, businessId },
  });

  if (!document) throw new NotFoundException('Document not found');

  const fileName = this.requireText(body.fileName, 'fileName', 255);
  const fileUrl = this.requireText(body.fileUrl, 'fileUrl', 14 * 1024 * 1024);

  const fileSizeBytes =
    body.fileSizeBytes == null
      ? 0
      : this.intInRange(
          body.fileSizeBytes,
          'fileSizeBytes',
          0,
          Number.MAX_SAFE_INTEGER,
        );

  const mimeType = this.optionalText(body.mimeType, 'mimeType', 127);

  const action = this.oneOf(
    body.action ?? 'store_as_new_version',
    ['replace_original', 'store_as_new_version'],
    'action',
  );

  const version = await this.prisma.$transaction(async (tx: any) => {
    await this.takeStorage(
      tx,
      businessId,
      BigInt(fileSizeBytes),
      req.entitlement.storageGb,
    );

    const latest = await tx.administrativeDocumentVersion.findFirst({
      where: { businessId, documentId },
      orderBy: { versionNumber: 'desc' },
      select: { versionNumber: true },
    });

    const created = await tx.administrativeDocumentVersion.create({
      data: {
        businessId,
        documentId,
        versionNumber: (latest?.versionNumber ?? 0) + 1,
        fileName,
        fileUrl,
        fileSizeBytes: BigInt(fileSizeBytes),
        mimeType,
        createdBy: this.me(req),
      },
    });

    if (action === 'replace_original') {
      await tx.administrativeDocument.updateMany({
        where: { id: documentId, businessId },
        data: {
          fileName,
          fileUrl,
          fileSizeBytes: BigInt(fileSizeBytes),
          mimeType,
          updatedAt: new Date(),
        },
      });
    }

    await this.logActivity(tx, {
      businessId,
      clientId: document.clientId,
      actorId: this.me(req),
      action: 'document.version_approved',
      entityType: 'document',
      entityId: documentId,
      metadata: { versionId: created.id, action },
    });

    return created;
  });

  return { data: this.serializeDocument(version) };
}

async getDocumentDownload(
  req: any,
  businessId: string,
  documentId: string,
) {
  const document = await this.prisma.administrativeDocument.findFirst({
    where: { id: documentId, businessId },
    select: {
      id: true,
      clientId: true,
      fileName: true,
      fileUrl: true,
    },
  });

  if (!document) throw new NotFoundException('Document not found');

  await this.loadClient(req, document.clientId, { allowArchived: true });

  await this.logActivity(this.prisma, {
    businessId,
    clientId: document.clientId,
    actorId: this.me(req),
    action: 'document.downloaded',
    entityType: 'document',
    entityId: documentId,
    metadata: { fileName: document.fileName },
  });

  return {
    data: {
      file_name: document.fileName,
      file_url: await this.authorizedDocumentUrl(
        document.fileUrl,
        businessId,
      ),
    },
  };
}

async getDocumentVersionDownload(
  req: any,
  businessId: string,
  documentId: string,
  versionId: string,
) {
  const version =
    await this.prisma.administrativeDocumentVersion.findFirst({
      where: { id: versionId, documentId, businessId },
      select: { id: true, fileName: true, fileUrl: true },
    });

  if (!version) {
    throw new NotFoundException('Document version not found');
  }

  const document = await this.prisma.administrativeDocument.findFirst({
    where: { id: documentId, businessId },
    select: { clientId: true },
  });

  if (!document) throw new NotFoundException('Document not found');

  await this.loadClient(req, document.clientId, { allowArchived: true });

  await this.logActivity(this.prisma, {
    businessId,
    clientId: document.clientId,
    actorId: this.me(req),
    action: 'document.version_downloaded',
    entityType: 'document',
    entityId: documentId,
    metadata: { versionId, fileName: version.fileName },
  });

  return {
    data: {
      file_name: version.fileName,
      file_url: await this.authorizedDocumentUrl(
        version.fileUrl,
        businessId,
      ),
    },
  };
}

async assignDocument(
  req: any,
  businessId: string,
  documentId: string,
  body: any,
) {
  this.requireManager(req);

  const workerId = this.requireUuid(body.workerId, 'workerId');
  const remark = this.optionalText(body.remark, 'remark', 1000);
  const dueAt = this.optionalDateTime(body.dueAt, 'dueAt');

  const priority = this.oneOf(
    body.priority ?? 'normal',
    ['low', 'normal', 'high', 'urgent'],
    'priority',
  );

  const document = await this.prisma.administrativeDocument.findFirst({
    where: { id: documentId, businessId },
    select: { id: true, clientId: true, fileName: true },
  });

  if (!document) throw new NotFoundException('Document not found');

  await this.requireWorkerInBusiness(businessId, workerId);

  const assignment =
    await this.prisma.administrativeClientWorker.findUnique({
      where: {
        clientId_workerId: {
          clientId: document.clientId,
          workerId,
        },
      },
    });

  if (!assignment) {
    throw new ConflictException('Assign this worker to the client first');
  }

  const result = await this.prisma.$transaction(async (tx: any) => {
    const moved = await tx.administrativeDocument.updateMany({
      where: {
        id: documentId,
        businessId,
        status: 'stored',
      },
      data: {
        status: 'assigned',
        updatedAt: new Date(),
      },
    });

    if (moved.count === 0) {
      throw new ConflictException(
        'Document is not available for assignment',
      );
    }

    const task = await tx.administrativeTask.create({
      data: {
        businessId,
        clientId: document.clientId,
        documentId,
        assignedTo: workerId,
        assignedBy: this.me(req),
        title:
          this.optionalText(body.title, 'title', 200) ||
          document.fileName,
        remark,
        dueAt,
        priority,
        status: 'assigned',
      },
      include: {
        client: { select: { name: true } },
        assignedWorker: { select: { full_name: true } },
      },
    });

    await this.logActivity(tx, {
      businessId,
      clientId: document.clientId,
      actorId: this.me(req),
      action: 'document.assigned',
      entityType: 'document',
      entityId: documentId,
      metadata: { workerId, taskId: task.id },
    });

    const notification = await this.createTaskNotification(tx, {
      businessId,
      userId: workerId,
      taskId: task.id,
      clientId: document.clientId,
      title: 'New task assigned',
      body: task.title,
      type: 'administrative_task_assigned',
    });

    return { task, notifications: [notification] };
  });

  this.emitTaskNotifications(req, result.notifications);

  return { data: result.task };
}

// ── Tasks ──────────────────────────────────────────────

async getTasks(req: any, businessId: string, query: any) {
  const pagination = this.preparePagination(query);
  const where: any = { businessId };

  if (!this.isManager(req)) {
    where.assignedTo = this.me(req);
  } else if (query.assignedTo !== undefined) {
    where.assignedTo = this.requireUuid(
      String(query.assignedTo),
      'assignedTo',
    );
  }

  if (query.status !== undefined) {
    where.status = this.oneOf(
      String(query.status),
      ['assigned', 'in_progress', 'submitted', 'approved', 'rejected'],
      'status',
    );
  }

  if (query.clientId !== undefined) {
    where.clientId = this.requireUuid(
      String(query.clientId),
      'clientId',
    );
  }

  if (query.overdue === 'true') {
    where.dueAt = { lt: new Date() };

    if (where.status === undefined) {
      where.status = { in: ['assigned', 'in_progress'] };
    }
  }

  const rows = await this.prisma.administrativeTask.findMany({
    where,
    orderBy: [
      { dueAt: { sort: 'asc', nulls: 'last' } },
      { createdAt: 'desc' },
    ],
    take: pagination.limit + 1,
    skip: pagination.offset,
    include: {
      client: { select: { name: true } },
      assignedWorker: { select: { full_name: true } },
    },
  });

  return this.paged(rows, pagination);
}

async createTask(req: any, businessId: string, body: any) {
  const manager = this.isManager(req);

  const data: any = {
    businessId,
    assignedBy: this.me(req),
    status: 'assigned',
    title: this.requireText(body.title, 'title'),
    remark: this.optionalText(body.remark, 'remark', 1000),
    dueAt: this.optionalDateTime(body.dueAt, 'dueAt'),
    priority: this.oneOf(
      body.priority ?? 'normal',
      ['low', 'normal', 'high', 'urgent'],
      'priority',
    ),
  };

  if (manager) {
    data.clientId = this.optionalUuid(body.clientId, 'clientId');
    data.documentId = this.optionalUuid(body.documentId, 'documentId');
    data.assignedTo = this.optionalUuid(body.assignedTo, 'assignedTo');

    if (data.clientId) {
      await this.loadClient(req, data.clientId, {
        allowArchived: true,
      });
    }

    if (data.documentId) {
      const document =
        await this.prisma.administrativeDocument.findFirst({
          where: { id: data.documentId, businessId },
          select: { clientId: true },
        });

      if (!document) throw new NotFoundException('Document not found');

      if (
        data.clientId &&
        data.clientId !== document.clientId
      ) {
        throw new BadRequestException(
          'documentId does not belong to clientId',
        );
      }

      data.clientId = document.clientId;
    }

    if (data.assignedTo) {
      await this.requireWorkerInBusiness(
        businessId,
        data.assignedTo,
      );

      if (data.clientId) {
        const assignment =
          await this.prisma.administrativeClientWorker.findUnique({
            where: {
              clientId_workerId: {
                clientId: data.clientId,
                workerId: data.assignedTo,
              },
            },
          });

        if (!assignment) {
          throw new ConflictException(
            'Assign this worker to the client first',
          );
        }
      }
    }
  } else {
    data.assignedTo = this.me(req);
  }

  const result = await this.prisma.$transaction(async (tx: any) => {
    const created = await tx.administrativeTask.create({ data });

    await this.logActivity(tx, {
      businessId,
      clientId: created.clientId,
      actorId: this.me(req),
      action: 'task.created',
      entityType: 'task',
      entityId: created.id,
    });

    const task = await tx.administrativeTask.findFirst({
      where: { id: created.id, businessId },
      include: {
        client: { select: { name: true } },
        assignedWorker: { select: { full_name: true } },
      },
    });

    const notification =
      data.assignedTo && data.assignedTo !== this.me(req)
        ? await this.createTaskNotification(tx, {
            businessId,
            userId: data.assignedTo,
            taskId: created.id,
            clientId: created.clientId,
            title: 'New task assigned',
            body: created.title,
            type: 'administrative_task_assigned',
          })
        : null;

    return { task, notifications: [notification] };
  });

  this.emitTaskNotifications(req, result.notifications);

  return { data: result.task };
}

private async loadTask(businessId: string, taskId: string) {
  const task = await this.prisma.administrativeTask.findFirst({
    where: { id: taskId, businessId },
  });

  if (!task) throw new NotFoundException('Task not found');

  return task;
}

async getTaskComments(
  req: any,
  businessId: string,
  taskId: string,
) {
  const task = await this.loadTask(businessId, taskId);

  if (!this.isManager(req) && task.assignedTo !== this.me(req)) {
    throw new NotFoundException('Task not found');
  }

  const rows = await this.prisma.administrativeTaskComment.findMany({
    where: { businessId, taskId },
    orderBy: { createdAt: 'asc' },
  });

  return { data: rows };
}

async createTaskComment(
  req: any,
  businessId: string,
  taskId: string,
  body: any,
) {
  const task = await this.loadTask(businessId, taskId);

  if (!this.isManager(req) && task.assignedTo !== this.me(req)) {
    throw new NotFoundException('Task not found');
  }

  const commentBody = this.requireText(body.body, 'body', 2000);

  const comment = await this.prisma.$transaction(async (tx: any) => {
    const created = await tx.administrativeTaskComment.create({
      data: {
        businessId,
        taskId,
        authorId: this.me(req),
        body: commentBody,
      },
    });

    await this.logActivity(tx, {
      businessId,
      clientId: task.clientId,
      actorId: this.me(req),
      action: 'task.comment_added',
      entityType: 'task',
      entityId: taskId,
    });

    return created;
  });

  return { data: comment };
}

async updateTask(
  req: any,
  businessId: string,
  taskId: string,
  body: any,
) {
  const task = await this.loadTask(businessId, taskId);
  const data: any = {};

  if (this.isManager(req)) {
    if (body.title !== undefined) {
      data.title = this.requireText(body.title, 'title');
    }

    if (body.remark !== undefined) {
      data.remark = this.optionalText(body.remark, 'remark', 1000);
    }

    if (body.dueAt !== undefined) {
      data.dueAt = this.optionalDateTime(body.dueAt, 'dueAt');
    }

    if (body.assignedTo !== undefined) {
      data.assignedTo = this.optionalUuid(
        body.assignedTo,
        'assignedTo',
      );

      if (data.assignedTo) {
        await this.requireWorkerInBusiness(
          businessId,
          data.assignedTo,
        );
      }
    }
  } else {
    if (task.assignedTo !== this.me(req)) {
      throw new NotFoundException('Task not found');
    }

    if (body.status !== 'in_progress') {
      throw new ForbiddenException(
        'You can only mark your own task as in_progress',
      );
    }

    data.status = 'in_progress';
  }

  if (Object.keys(data).length === 0) {
    throw new BadRequestException('No valid fields supplied');
  }

  const where: any = { id: taskId, businessId };

  if (data.status === 'in_progress') {
    where.status = 'assigned';
  }

  const result = await this.prisma.$transaction(async (tx: any) => {
    const updated = await tx.administrativeTask.updateMany({
      where,
      data: { ...data, updatedAt: new Date() },
    });

    if (updated.count === 0) {
      throw new ConflictException(
        'Task is not in a state that allows this change',
      );
    }

    if (task.documentId && data.status === 'in_progress') {
      await tx.administrativeDocument.updateMany({
        where: {
          id: task.documentId,
          businessId,
          status: 'assigned',
        },
        data: {
          status: 'in_progress',
          updatedAt: new Date(),
        },
      });
    }

    await this.logActivity(tx, {
      businessId,
      clientId: task.clientId,
      actorId: this.me(req),
      action: 'task.updated',
      entityType: 'task',
      entityId: taskId,
      metadata: { fields: Object.keys(data) },
    });

    const updatedTask = await tx.administrativeTask.findFirst({
      where: { id: taskId, businessId },
    });

    const notification =
      data.assignedTo && data.assignedTo !== task.assignedTo
        ? await this.createTaskNotification(tx, {
            businessId,
            userId: data.assignedTo,
            taskId,
            clientId: task.clientId,
            title: 'Task assigned to you',
            body: task.title,
            type: 'administrative_task_assigned',
          })
        : null;

    return { task: updatedTask, notifications: [notification] };
  });

  this.emitTaskNotifications(req, result.notifications);

  return { data: result.task };
}

async submitTask(
  req: any,
  businessId: string,
  taskId: string,
  body: any,
) {
  const task = await this.loadTask(businessId, taskId);

  if (task.assignedTo !== this.me(req)) {
    throw new ForbiddenException(
      'Only the assigned worker can submit this task',
    );
  }

  const remark = this.optionalText(body.remark, 'remark', 1000);

  let submittedVersion: any = null;

  if (task.documentId) {
    const fileSizeBytes = this.intInRange(
      body.fileSizeBytes,
      'fileSizeBytes',
      0,
      Number.MAX_SAFE_INTEGER,
    );

    submittedVersion = {
      fileName: this.requireText(body.fileName, 'fileName', 255),
      fileUrl: this.requireText(
        body.fileUrl,
        'fileUrl',
        14 * 1024 * 1024,
      ),
      fileSizeBytes: BigInt(fileSizeBytes),
      mimeType: this.optionalText(body.mimeType, 'mimeType', 127),
    };
  }

  const result = await this.prisma.$transaction(async (tx: any) => {
    let submittedVersionId: string | null = null;

    if (submittedVersion) {
      await this.takeStorage(
        tx,
        businessId,
        submittedVersion.fileSizeBytes,
        req.entitlement.storageGb,
      );

      const latest =
        await tx.administrativeDocumentVersion.findFirst({
          where: {
            businessId,
            documentId: task.documentId,
          },
          orderBy: { versionNumber: 'desc' },
          select: { versionNumber: true },
        });

      const version =
        await tx.administrativeDocumentVersion.create({
          data: {
            businessId,
            documentId: task.documentId,
            versionNumber: (latest?.versionNumber ?? 0) + 1,
            ...submittedVersion,
            createdBy: this.me(req),
          },
        });

      submittedVersionId = version.id;
    }

    const updated = await tx.administrativeTask.updateMany({
      where: {
        id: taskId,
        businessId,
        assignedTo: this.me(req),
        status: { in: ['assigned', 'in_progress'] },
      },
      data: {
        status: 'submitted',
        submittedVersionId,
        updatedAt: new Date(),
      },
    });

    if (updated.count === 0) {
      throw new ConflictException(
        'Task cannot be submitted from its current status',
      );
    }

    if (task.documentId) {
      await tx.administrativeDocument.updateMany({
        where: { id: task.documentId, businessId },
        data: {
          status: 'submitted',
          updatedAt: new Date(),
        },
      });
    }

    await this.logActivity(tx, {
      businessId,
      clientId: task.clientId,
      actorId: this.me(req),
      action: 'task.submitted',
      entityType: 'task',
      entityId: taskId,
      metadata: { remark },
    });

    const submittedTask = await tx.administrativeTask.findFirst({
      where: { id: taskId, businessId },
      include: {
        client: { select: { name: true } },
        assignedWorker: { select: { full_name: true } },
      },
    });

    const managers = await this.taskManagerRecipients(tx, businessId);

    const notifications = await Promise.all(
      managers
        .filter((userId: string) => userId !== this.me(req))
        .map((userId: string) =>
          this.createTaskNotification(tx, {
            businessId,
            userId,
            taskId,
            clientId: task.clientId,
            title: 'Task submitted for review',
            body: `${task.title} is ready for review.`,
            type: 'administrative_task_submitted',
          }),
        ),
    );

    return { task: submittedTask, notifications };
  });

  this.emitTaskNotifications(req, result.notifications);

  return { data: result.task };
}

async reviewTask(
  req: any,
  businessId: string,
  taskId: string,
  body: any,
) {
  this.requireManager(req);

  const decision = this.oneOf(
    body.decision,
    ['approve', 'reject'],
    'decision',
  );

  const remark = this.optionalText(body.remark, 'remark', 1000);

  let storageAction: string | null = null;

  if (decision === 'approve') {
    storageAction = this.oneOf(
      body.storageAction,
      ['replace_original', 'store_as_new_version'],
      'storageAction',
    );
  }

  if (decision === 'reject' && !remark) {
    throw new BadRequestException(
      'remark is required when rejecting',
    );
  }

  const task = await this.loadTask(businessId, taskId);
  const now = new Date();

  const result = await this.prisma.$transaction(async (tx: any) => {
    const approved = decision === 'approve';

    const version = task.submittedVersionId
      ? await tx.administrativeDocumentVersion.findFirst({
          where: {
            id: task.submittedVersionId,
            businessId,
            documentId: task.documentId,
          },
        })
      : null;

    if (approved && task.documentId && !version) {
      throw new ConflictException(
        'The worker has not submitted a replacement document',
      );
    }

    const updated = await tx.administrativeTask.updateMany({
      where: {
        id: taskId,
        businessId,
        status: 'submitted',
      },
      data: {
        status: approved ? 'approved' : 'in_progress',
        completedAt: approved ? now : null,
        reviewedBy: this.me(req),
        reviewedAt: now,
        reviewAction: approved ? storageAction : 'rejected',
        updatedAt: now,
      },
    });

    if (updated.count === 0) {
      throw new ConflictException(
        'Only submitted work can be reviewed',
      );
    }

    if (task.documentId) {
      const documentData: any = {
        status: approved ? 'approved' : 'in_progress',
        updatedAt: now,
      };

      if (
        approved &&
        storageAction === 'replace_original' &&
        version
      ) {
        Object.assign(documentData, {
          fileName: version.fileName,
          fileUrl: version.fileUrl,
          fileSizeBytes: version.fileSizeBytes,
          mimeType: version.mimeType,
        });
      }

      await tx.administrativeDocument.updateMany({
        where: { id: task.documentId, businessId },
        data: documentData,
      });
    }

    await this.logActivity(tx, {
      businessId,
      clientId: task.clientId,
      actorId: this.me(req),
      action: approved ? 'task.approved' : 'task.rejected',
      entityType: 'task',
      entityId: taskId,
      metadata: { remark, storageAction },
    });

    const reviewedTask = await tx.administrativeTask.findFirst({
      where: { id: taskId, businessId },
      include: {
        client: { select: { name: true } },
        assignedWorker: { select: { full_name: true } },
      },
    });

    const notification = await this.createTaskNotification(tx, {
      businessId,
      userId: task.assignedTo,
      taskId,
      clientId: task.clientId,
      title: approved ? 'Task approved' : 'Task needs more work',
      body: approved
        ? `${task.title} was approved.`
        : `${task.title} was returned for revision.`,
      type: approved
        ? 'administrative_task_approved'
        : 'administrative_task_rejected',
    });

    return { task: reviewedTask, notifications: [notification] };
  });

  this.emitTaskNotifications(req, result.notifications);

  return { data: result.task };
}

// ── Financial entries ──────────────────────────────────

async getFinancialEntries(
  req: any,
  businessId: string,
  query: any,
) {
  this.requireManager(req);

  const pagination = this.preparePagination(query);
  const where: any = { businessId };

  if (query.type !== undefined) {
    where.entryType = this.oneOf(
      String(query.type),
      ['revenue', 'expense'],
      'type',
    );
  }

  if (query.clientId !== undefined) {
    where.clientId = this.requireUuid(
      String(query.clientId),
      'clientId',
    );
  }

  const rows =
    await this.prisma.administrativeFinancialEntry.findMany({
      where,
      include: { client: { select: { name: true } } },
      orderBy: { occurredAt: 'desc' },
      take: pagination.limit + 1,
      skip: pagination.offset,
    });

  const result = this.paged(rows, pagination);

  result.data = result.data.map((entry: any) => ({
    id: entry.id,
    business_id: entry.businessId,
    client_id: entry.clientId,
    client_name: entry.client?.name ?? null,
    invoice_id: entry.invoiceId,
    entry_type: entry.entryType,
    amount: Number(entry.amount),
    occurred_at: entry.occurredAt,
    description: entry.description,
    created_at: entry.createdAt,
  }));

  return result;
}

async createFinancialEntry(
  req: any,
  businessId: string,
  body: any,
) {
  this.requireManager(req);

  const entryType = this.oneOf(
    body.entry_type,
    ['revenue', 'expense'],
    'entry_type',
  );

  const amount = Number(body.amount);

  if (!Number.isFinite(amount) || amount < 0) {
    throw new BadRequestException(
      'amount must be a non-negative number',
    );
  }

  const clientId = this.optionalUuid(body.client_id, 'client_id');

  if (clientId) await this.loadClient(req, clientId);

  const entry = await this.prisma.$transaction(async (tx: any) => {
    const created =
      await tx.administrativeFinancialEntry.create({
        data: {
          businessId,
          clientId,
          entryType,
          amount,
          description: this.requireText(
            body.description,
            'description',
            1000,
          ),
          createdBy: this.me(req),
        },
      });

    await this.logActivity(tx, {
      businessId,
      clientId,
      actorId: this.me(req),
      action: `financial_entry.${entryType}`,
      entityType: 'financial_entry',
      entityId: created.id,
      metadata: { amount },
    });

    return created;
  });

  return { data: entry };
}

async updateFinancialEntry(
  req: any,
  businessId: string,
  entryId: string,
  body: any,
) {
  this.requireManager(req);

  const current =
    await this.prisma.administrativeFinancialEntry.findFirst({
      where: { id: entryId, businessId },
    });

  if (!current) {
    throw new NotFoundException('Financial entry not found');
  }

  if (current.invoiceId) {
    throw new ConflictException(
      'Invoice payment entries cannot be edited here',
    );
  }

  const data: any = {};

  if (body.entry_type !== undefined) {
    data.entryType = this.oneOf(
      body.entry_type,
      ['revenue', 'expense'],
      'entry_type',
    );
  }

  if (body.amount !== undefined) {
    const amount = Number(body.amount);

    if (!Number.isFinite(amount) || amount < 0) {
      throw new BadRequestException(
        'amount must be a non-negative number',
      );
    }

    data.amount = amount;
  }

  if (body.description !== undefined) {
    data.description = this.requireText(
      body.description,
      'description',
      1000,
    );
  }

  if (body.client_id !== undefined) {
    data.clientId = this.optionalUuid(
      body.client_id,
      'client_id',
    );

    if (data.clientId) {
      await this.loadClient(req, data.clientId);
    }
  }

  if (Object.keys(data).length === 0) {
    throw new BadRequestException('No valid fields supplied');
  }

  const entry = await this.prisma.$transaction(async (tx: any) => {
    await tx.administrativeFinancialEntry.updateMany({
      where: { id: entryId, businessId },
      data,
    });

    await this.logActivity(tx, {
      businessId,
      clientId: data.clientId ?? current.clientId,
      actorId: this.me(req),
      action: 'financial_entry.updated',
      entityType: 'financial_entry',
      entityId: entryId,
      metadata: { fields: Object.keys(data) },
    });

    return tx.administrativeFinancialEntry.findFirst({
      where: { id: entryId, businessId },
      include: { client: { select: { name: true } } },
    });
  });

  return {
    data: {
      id: entry.id,
      business_id: entry.businessId,
      client_id: entry.clientId,
      client_name: entry.client?.name ?? null,
      entry_type: entry.entryType,
      amount: Number(entry.amount),
      description: entry.description,
      occurred_at: entry.occurredAt,
    },
  };
}

// ── Invoices ───────────────────────────────────────────

async getInvoices(
  req: any,
  businessId: string,
  query: any,
) {
  this.requireManager(req);

  const pagination = this.preparePagination(query);

  const rows = await this.prisma.administrativeInvoice.findMany({
    where: { businessId },
    include: {
      client: { select: { name: true } },
      items: true,
    },
    orderBy: { createdAt: 'desc' },
    take: pagination.limit + 1,
    skip: pagination.offset,
  });

  const result = this.paged(rows, pagination);
  result.data = result.data.map((row: any) =>
    this.serializeInvoice(row),
  );

  return result;
}

async createInvoice(
  req: any,
  businessId: string,
  body: any,
) {
  this.requireManager(req);

  const clientId = this.requireUuid(body.client_id, 'client_id');
  await this.loadClient(req, clientId);

  if (
    !Array.isArray(body.items) ||
    body.items.length === 0 ||
    body.items.length > 100
  ) {
    throw new BadRequestException(
      'items must contain between 1 and 100 entries',
    );
  }

  const items = body.items.map((item: any, index: number) => {
    const quantity = Number(item.quantity);
    const unitPrice = Number(item.unit_price);

    if (!Number.isFinite(quantity) || quantity <= 0) {
      throw new BadRequestException(
        `items[${index}].quantity must be greater than zero`,
      );
    }

    if (!Number.isFinite(unitPrice) || unitPrice < 0) {
      throw new BadRequestException(
        `items[${index}].unit_price must be non-negative`,
      );
    }

    return {
      description: this.requireText(
        item.description,
        `items[${index}].description`,
        500,
      ),
      quantity,
      unitPrice,
      lineTotal: quantity * unitPrice,
    };
  });

  const subtotal = items.reduce(
    (sum: number, item: any) => sum + item.lineTotal,
    0,
  );

  const taxAmount = Number(body.tax_amount ?? 0);

  if (!Number.isFinite(taxAmount) || taxAmount < 0) {
    throw new BadRequestException(
      'tax_amount must be non-negative',
    );
  }

  const totalAmount = subtotal + taxAmount;

  const dueDate =
    body.due_date == null || body.due_date === ''
      ? null
      : this.parseDateTime(
          `${body.due_date}T00:00:00.000Z`,
          'due_date',
        );

  const invoice = await this.prisma.$transaction(async (tx: any) => {
    const created = await tx.administrativeInvoice.create({
      data: {
        businessId,
        clientId,
        invoiceNumber: this.requireText(
          body.invoice_number,
          'invoice_number',
          80,
        ),
        subtotal,
        taxAmount,
        totalAmount,
        dueDate,
        notes: this.optionalText(body.notes, 'notes', 4000),
        createdBy: this.me(req),
        items: { create: items },
      },
      include: {
        client: { select: { name: true } },
        items: true,
      },
    });

    await this.logActivity(tx, {
      businessId,
      clientId,
      actorId: this.me(req),
      action: 'invoice.created',
      entityType: 'invoice',
      entityId: created.id,
      metadata: {
        invoiceNumber: created.invoiceNumber,
        totalAmount,
      },
    });

    return created;
  });

  return { data: this.serializeInvoice(invoice) };
}

async getInvoice(
  req: any,
  businessId: string,
  invoiceId: string,
) {
  this.requireManager(req);

  const invoice = await this.prisma.administrativeInvoice.findFirst({
    where: { id: invoiceId, businessId },
    include: {
      client: { select: { name: true } },
      items: true,
    },
  });

  if (!invoice) throw new NotFoundException('Invoice not found');

  return this.serializeInvoice(invoice);
}

async sendInvoice(
  req: any,
  businessId: string,
  invoiceId: string,
) {
  this.requireManager(req);

  const invoice = await this.prisma.$transaction(async (tx: any) => {
    const updated = await tx.administrativeInvoice.updateMany({
      where: {
        id: invoiceId,
        businessId,
        status: 'draft',
      },
      data: {
        status: 'sent',
        sentAt: new Date(),
        updatedAt: new Date(),
      },
    });

    if (updated.count === 0) {
      throw new ConflictException('Only draft invoices can be sent');
    }

    await this.logActivity(tx, {
      businessId,
      actorId: this.me(req),
      action: 'invoice.sent',
      entityType: 'invoice',
      entityId: invoiceId,
    });

    return tx.administrativeInvoice.findFirst({
      where: { id: invoiceId, businessId },
      include: {
        client: { select: { name: true } },
        items: true,
      },
    });
  });

  return { data: this.serializeInvoice(invoice) };
}

async voidInvoice(
  req: any,
  businessId: string,
  invoiceId: string,
) {
  this.requireManager(req);

  const invoice = await this.prisma.$transaction(async (tx: any) => {
    const updated = await tx.administrativeInvoice.updateMany({
      where: {
        id: invoiceId,
        businessId,
        status: { in: ['draft', 'sent'] },
      },
      data: {
        status: 'void',
        updatedAt: new Date(),
      },
    });

    if (updated.count === 0) {
      throw new ConflictException(
        'This invoice can no longer be voided',
      );
    }

    await this.logActivity(tx, {
      businessId,
      actorId: this.me(req),
      action: 'invoice.voided',
      entityType: 'invoice',
      entityId: invoiceId,
    });

    return tx.administrativeInvoice.findFirst({
      where: { id: invoiceId, businessId },
      include: {
        client: { select: { name: true } },
        items: true,
      },
    });
  });

  return { data: this.serializeInvoice(invoice) };
}

async recordInvoicePayment(
  req: any,
  businessId: string,
  invoiceId: string,
  body: any,
) {
  this.requireManager(req);

  const amount = Number(body.amount);

  if (!Number.isFinite(amount) || amount <= 0) {
    throw new BadRequestException(
      'amount must be greater than zero',
    );
  }

  const invoice = await this.prisma.$transaction(async (tx: any) => {
    const current = await tx.administrativeInvoice.findFirst({
      where: { id: invoiceId, businessId },
    });

    if (!current) throw new NotFoundException('Invoice not found');

    if (!['sent', 'paid'].includes(current.status)) {
      throw new ConflictException(
        'Only sent invoices can receive payments',
      );
    }

    const paidAmount = Number(current.paidAmount) + amount;

    if (paidAmount > Number(current.totalAmount) + 0.005) {
      throw new BadRequestException(
        'Payment exceeds the remaining invoice balance',
      );
    }

    const fullyPaid =
      paidAmount >= Number(current.totalAmount) - 0.005;

    await tx.administrativeInvoice.update({
      where: { id: invoiceId },
      data: {
        paidAmount,
        status: fullyPaid ? 'paid' : 'sent',
        paidAt: fullyPaid ? new Date() : null,
        updatedAt: new Date(),
      },
    });

    await tx.administrativeFinancialEntry.create({
      data: {
        businessId,
        clientId: current.clientId,
        invoiceId,
        entryType: 'revenue',
        amount,
        description: `Payment for invoice ${current.invoiceNumber}`,
        createdBy: this.me(req),
      },
    });

    await this.logActivity(tx, {
      businessId,
      clientId: current.clientId,
      actorId: this.me(req),
      action: 'invoice.payment_recorded',
      entityType: 'invoice',
      entityId: invoiceId,
      metadata: { amount, paidAmount },
    });

    return tx.administrativeInvoice.findFirst({
      where: { id: invoiceId, businessId },
      include: {
        client: { select: { name: true } },
        items: true,
      },
    });
  });

  return { data: this.serializeInvoice(invoice) };
}

async emailInvoice(
  req: any,
  businessId: string,
  invoiceId: string,
  body: any,
) {
  this.requireManager(req);

  // Inject your existing mail service into AdministrativeService.
  if (!this.mailService) {
    throw new ServiceUnavailableException(
      'Invoice email delivery is not configured',
    );
  }

  const to = this.requireText(body.email, 'email', 254);

  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(to)) {
    throw new BadRequestException('email is invalid');
  }

  const invoice = await this.prisma.administrativeInvoice.findFirst({
    where: { id: invoiceId, businessId },
    include: {
      client: { select: { name: true } },
      items: true,
    },
  });

  if (!invoice) throw new NotFoundException('Invoice not found');

  const escapeHtml = (value: any) =>
    String(value ?? '').replace(/[&<>"']/g, (char) =>
      ({
        '&': '&amp;',
        '<': '&lt;',
        '>': '&gt;',
        '"': '&quot;',
        "'": '&#39;',
      })[char]!,
    );

  const lines = invoice.items
    .map(
      (item: any) =>
        `<li>${escapeHtml(item.description)} — ${Number(
          item.quantity,
        )} × ${Number(item.unitPrice).toFixed(2)}</li>`,
    )
    .join('');

  await this.mailService.sendMail({
    to,
    subject: `Invoice ${invoice.invoiceNumber}`,
    html: `
      <p>Hello ${escapeHtml(invoice.client?.name)},</p>
      <p>Invoice ${escapeHtml(invoice.invoiceNumber)} for NGN
      ${Number(invoice.totalAmount).toFixed(2)}.</p>
      <ul>${lines}</ul>
      <p>${escapeHtml(invoice.notes)}</p>
    `,
  });

  if (invoice.status === 'draft') {
    await this.prisma.administrativeInvoice.updateMany({
      where: {
        id: invoiceId,
        businessId,
        status: 'draft',
      },
      data: {
        status: 'sent',
        sentAt: new Date(),
        updatedAt: new Date(),
      },
    });
  }

  await this.logActivity(this.prisma, {
    businessId,
    clientId: invoice.clientId,
    actorId: this.me(req),
    action: 'invoice.emailed',
    entityType: 'invoice',
    entityId: invoiceId,
    metadata: { to },
  });

  return { data: { id: invoiceId, sent: true } };
}

// ── Obligations ────────────────────────────────────────

async getObligations(
  req: any,
  businessId: string,
  query: any,
) {
  const pagination = this.preparePagination(query);

  const where: any = {
    businessId,
    isActive: query.active === 'false' ? false : true,
  };

  if (!this.isManager(req)) {
    where.assignedTo = this.me(req);
  }

  if (query.clientId !== undefined) {
    where.clientId = this.requireUuid(
      String(query.clientId),
      'clientId',
    );
  }

  if (query.due !== undefined) {
    const due = this.oneOf(
      String(query.due),
      ['overdue', '24h', '3d', '7d'],
      'due',
    );

    const now = Date.now();

    where.nextDueAt =
      due === 'overdue'
        ? { lt: new Date(now) }
        : {
            lt: new Date(
              now +
                ({ '24h': 1, '3d': 3, '7d': 7 } as any)[due] *
                  24 *
                  60 *
                  60 *
                  1000,
            ),
          };
  }

  const rows =
    await this.prisma.administrativeObligation.findMany({
      where,
      include: { client: { select: { name: true } } },
      orderBy: { nextDueAt: 'asc' },
      take: pagination.limit + 1,
      skip: pagination.offset,
    });

  return this.paged(rows, pagination);
}

async createObligation(
  req: any,
  businessId: string,
  body: any,
) {
  this.requireManager(req);

  const clientId = this.requireUuid(body.clientId, 'clientId');

  const recurrenceType = this.oneOf(
    body.recurrenceType,
    ['fixed', 'trailing'],
    'recurrenceType',
  );

  const intervalDays = this.intInRange(
    body.intervalDays,
    'intervalDays',
    1,
    3650,
  );

  let fixedDayOfMonth: number | null = null;

  if (
    body.fixedDayOfMonth !== undefined &&
    body.fixedDayOfMonth !== null
  ) {
    if (recurrenceType !== 'fixed') {
      throw new BadRequestException(
        'fixedDayOfMonth only applies to fixed recurrence',
      );
    }

    fixedDayOfMonth = this.intInRange(
      body.fixedDayOfMonth,
      'fixedDayOfMonth',
      1,
      31,
    );

    if (intervalDays < 28) {
      throw new BadRequestException(
        'fixedDayOfMonth needs an intervalDays of at least 28',
      );
    }
  }

  const data: any = {
    businessId,
    clientId,
    recurrenceType,
    intervalDays,
    fixedDayOfMonth,
    title: this.requireText(body.title, 'title'),
    nextDueAt: this.parseDateTime(
      body.nextDueAt,
      'nextDueAt',
    ),
    assignedTo: this.optionalUuid(
      body.assignedTo,
      'assignedTo',
    ),
    createdBy: this.me(req),
  };

  await this.loadClient(req, clientId);

  if (data.assignedTo) {
    await this.requireWorkerInBusiness(
      businessId,
      data.assignedTo,
    );
  }

  const created = await this.prisma.$transaction(async (tx: any) => {
    const obligation = await tx.administrativeObligation.create({
      data,
      include: { client: { select: { name: true } } },
    });

    await this.logActivity(tx, {
      businessId,
      clientId,
      actorId: this.me(req),
      action: 'obligation.created',
      entityType: 'obligation',
      entityId: obligation.id,
    });

    return obligation;
  });

  return { data: created };
}

async completeObligation(
  req: any,
  businessId: string,
  obligationId: string,
  body: any,
) {
  let expectedDueAt: Date | null = null;

  if (
    body?.expectedDueAt !== undefined &&
    body?.expectedDueAt !== null
  ) {
    expectedDueAt = new Date(body.expectedDueAt);

    if (Number.isNaN(expectedDueAt.getTime())) {
      throw new BadRequestException(
        'expectedDueAt must be a valid date',
      );
    }
  }

  const obligation =
    await this.prisma.administrativeObligation.findFirst({
      where: {
        id: obligationId,
        businessId,
        isActive: true,
      },
    });

  if (!obligation) {
    throw new NotFoundException('Obligation not found');
  }

  if (
    !this.isManager(req) &&
    obligation.assignedTo !== this.me(req)
  ) {
    throw new NotFoundException('Obligation not found');
  }

  if (
    expectedDueAt &&
    expectedDueAt.getTime() !== obligation.nextDueAt.getTime()
  ) {
    throw new ConflictException(
      'This obligation was just updated. Reload and try again.',
    );
  }

  const completedAt = new Date();
  const nextDueAt = this.computeNextDue(
    obligation,
    completedAt,
  );

  const updated = await this.prisma.$transaction(async (tx: any) => {
    const result = await tx.administrativeObligation.updateMany({
      where: {
        id: obligationId,
        businessId,
        isActive: true,
        nextDueAt: obligation.nextDueAt,
      },
      data: {
        nextDueAt,
        lastCompletedAt: completedAt,
        updatedAt: completedAt,
      },
    });

    if (result.count === 0) {
      throw new ConflictException(
        'This obligation was just updated. Reload and try again.',
      );
    }

    await this.logActivity(tx, {
      businessId,
      clientId: obligation.clientId,
      actorId: this.me(req),
      action: 'obligation.completed',
      entityType: 'obligation',
      entityId: obligationId,
      metadata: {
        previousDueAt: obligation.nextDueAt,
        completedAt,
        nextDueAt,
      },
    });

    return tx.administrativeObligation.findFirst({
      where: { id: obligationId, businessId },
    });
  });

  return { data: updated };
}

// ── Activity log ───────────────────────────────────────

async getActivity(
  req: any,
  businessId: string,
  query: any,
) {
  this.requireManager(req);

  const pagination = this.preparePagination(query);

  const where: any = { businessId };

  if (query.clientId !== undefined) {
    where.clientId = this.requireUuid(
      String(query.clientId),
      'clientId',
    );
  }

  if (typeof query.entityType === 'string') {
    where.entityType = query.entityType.slice(0, 50);
  }

  if (typeof query.action === 'string') {
    where.action = query.action.slice(0, 80);
  }

  const rows =
    await this.prisma.administrativeActivityLog.findMany({
      where,
      orderBy: { createdAt: 'desc' },
      take: pagination.limit + 1,
      skip: pagination.offset,
    });

  return this.paged(rows, pagination);
}

}