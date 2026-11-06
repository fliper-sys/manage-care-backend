import {
  Injectable,
  BadRequestException,
  ForbiddenException,
  NotFoundException,
  ConflictException,
  ServiceUnavailableException,
  HttpException,
  HttpStatus,
} from '@nestjs/common';
import * as crypto from 'crypto';
import { PrismaService } from '@app/common';

const GRACE_DAYS = 7;
const ENTITLEMENT_TTL_MS = 60 * 1000;
const ENTITLEMENT_CACHE_MAX = 5000;
const DASHBOARD_DUE_ITEMS = 10;
const FOLDER_LIST_CAP = 200;
const GIB = 1024n * 1024n * 1024n;
const DAY_MS = 24 * 60 * 60 * 1000;

const MANAGER_ROLES = ['owner', 'admin', 'sub_admin'];

const TIER_LIMITS = {
  tier1: { storageGb: 4, staffLimit: 4, clientLimit: 30, branchLimit: 0 },
  tier2: { storageGb: 10, staffLimit: 10, clientLimit: 75, branchLimit: 2 },
  tier3: { storageGb: 25, staffLimit: 20, clientLimit: 200, branchLimit: 5 },
  premium: { storageGb: 50, staffLimit: 50, clientLimit: 400, branchLimit: 10 },
  enterprise: {
    storageGb: null,
    staffLimit: null,
    clientLimit: null,
    branchLimit: null,
  },
};

const PLAN_ID_RE =
  /^administrative_(tier1|tier2|tier3|premium|enterprise)_(3m|6m|12m)$/;

const TASK_STATUSES = [
  'assigned',
  'in_progress',
  'submitted',
  'approved',
  'rejected',
];

const STORAGE_ACTIONS = [
  'replace_original',
  'store_as_new_version',
];

const MAX_STORED_FILE_URL_LENGTH = 14 * 1024 * 1024;

const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const CLIENT_SELECT = {
  id: true,
  businessId: true,
  name: true,
  companyName: true,
  location: true,
  contactAddress: true,
  archivedAt: true,
  createdAt: true,
  updatedAt: true,
};

@Injectable()
export class AdministrativeService {
  private readonly entitlementCache = new Map<
    string,
    { result: any; at: number }
  >();

  constructor(private readonly prisma: PrismaService) {}

  // ---------------------------------------------------------
  // Shared validation helpers
  // ---------------------------------------------------------

  private requireUuid(value: any, name: string): string {
    if (typeof value !== 'string' || !UUID_RE.test(value)) {
      throw new BadRequestException(`${name} must be a valid id`);
    }

    return value;
  }

  private optionalUuid(value: any, name: string): string | null {
    if (value === undefined || value === null || value === '') {
      return null;
    }

    return this.requireUuid(value, name);
  }

  private requireText(
    value: any,
    name: string,
    max = 200,
  ): string {
    if (typeof value !== 'string' || value.trim() === '') {
      throw new BadRequestException(`${name} is required`);
    }

    const result = value.trim();

    if (result.length > max) {
      throw new BadRequestException(
        `${name} must be at most ${max} characters`,
      );
    }

    return result;
  }

  private optionalText(
    value: any,
    name: string,
    max = 2000,
  ): string | null {
    if (value === undefined || value === null || value === '') {
      return null;
    }

    return this.requireText(value, name, max);
  }

  private parseDateTime(value: any, name: string): Date {
    if (typeof value !== 'string') {
      throw new BadRequestException(
        `${name} must be an ISO date or date-time`,
      );
    }

    const date = new Date(value);

    if (
      Number.isNaN(date.getTime()) ||
      date.getUTCFullYear() < 2000 ||
      date.getUTCFullYear() > 2100
    ) {
      throw new BadRequestException(`${name} is not a valid date`);
    }

    return date;
  }

  private optionalDateTime(
    value: any,
    name: string,
  ): Date | null {
    if (value === undefined || value === null || value === '') {
      return null;
    }

    return this.parseDateTime(value, name);
  }

  private intInRange(
    value: any,
    name: string,
    min: number,
    max: number,
  ): number {
    if (
      !Number.isInteger(value) ||
      value < min ||
      value > max
    ) {
      throw new BadRequestException(
        `${name} must be a whole number from ${min} to ${max}`,
      );
    }

    return value;
  }

  private oneOf<T>(
    value: T,
    allowed: readonly T[],
    name: string,
  ): T {
    if (!allowed.includes(value)) {
      throw new BadRequestException(
        `${name} must be one of: ${allowed.join(', ')}`,
      );
    }

    return value;
  }

  private paged(
    rows: any[],
    pagination: { page: number; limit: number },
  ) {
    const hasMore = rows.length > pagination.limit;

    return {
      data: hasMore ? rows.slice(0, pagination.limit) : rows,
      page: pagination.page,
      limit: pagination.limit,
      hasMore,
    };
  }

  private getActorId(user: any): string {
    if (!user?.id) {
      throw new ForbiddenException('Authenticated user not found');
    }

    return user.id;
  }

  private isManager(membership: any): boolean {
    if (!membership) return false;

    return (
      Boolean(membership.is_owner) ||
      MANAGER_ROLES.includes(
        String(membership.role || '').trim().toLowerCase(),
      )
    );
  }

  private requireManager(membership: any): void {
    if (!this.isManager(membership)) {
      throw new ForbiddenException('Owner or admin access required');
    }
  }

// Add these constants/helpers inside the class, before the methods below.

private readonly fileBucket =
  process.env.MINIO_BUCKET || 'managecare-files';

private credentialEncryptionKey(): Buffer {
  const configured =
    process.env.ADMIN_CREDENTIALS_ENCRYPTION_KEY || '';

  const key = /^[0-9a-f]{64}$/i.test(configured)
    ? Buffer.from(configured, 'hex')
    : Buffer.from(configured, 'base64');

  if (key.length !== 32) {
    throw new ServiceUnavailableException(
      'Client credential encryption is not configured',
    );
  }

  return key;
}

private encryptCredentials(credentials: any[]) {
  const iv = crypto.randomBytes(12);

  const cipher = crypto.createCipheriv(
    'aes-256-gcm',
    this.credentialEncryptionKey(),
    iv,
  );

  const ciphertext = Buffer.concat([
    cipher.update(JSON.stringify(credentials), 'utf8'),
    cipher.final(),
  ]);

  return {
    version: 1,
    iv: iv.toString('base64'),
    authTag: cipher.getAuthTag().toString('base64'),
    ciphertext: ciphertext.toString('base64'),
  };
}

private decryptCredentials(envelope: any): any[] {
  if (!envelope || envelope.version !== 1) {
    throw new ConflictException(
      'Stored credentials must be re-entered to enable encrypted storage',
    );
  }

  try {
    const decipher = crypto.createDecipheriv(
      'aes-256-gcm',
      this.credentialEncryptionKey(),
      Buffer.from(envelope.iv, 'base64'),
    );

    decipher.setAuthTag(
      Buffer.from(envelope.authTag, 'base64'),
    );

    const plaintext = Buffer.concat([
      decipher.update(
        Buffer.from(envelope.ciphertext, 'base64'),
      ),
      decipher.final(),
    ]).toString('utf8');

    const parsed = JSON.parse(plaintext);

    if (!Array.isArray(parsed)) {
      throw new Error('Invalid credentials');
    }

    return parsed;
  } catch {
    throw new ConflictException(
      'Stored credentials could not be decrypted',
    );
  }
}

private verifyAccessPasscode(
  passcode: string,
  stored: string | null,
): boolean {
  if (typeof stored !== 'string') return false;

  const [scheme, salt, hash] = stored.split('$');

  if (
    scheme !== 'scrypt' ||
    !salt ||
    !/^[0-9a-f]{64}$/i.test(hash || '')
  ) {
    return false;
  }

  const actual = crypto.scryptSync(passcode, salt, 32);
  const expected = Buffer.from(hash, 'hex');

  return crypto.timingSafeEqual(actual, expected);
}

private async createTaskNotification(
  tx: any,
  data: {
    businessId: string;
    userId: string;
    title: string;
    body: string;
    type: string;
    taskId: string;
    clientId?: string | null;
  },
) {
  if (!data.userId) return null;

  const profile = await tx.profiles.findUnique({
    where: { id: data.userId },
    select: { id: true },
  });

  if (!profile) return null;

  return tx.notifications.create({
    data: {
      user_id: data.userId,
      business_id: data.businessId,
      title: data.title,
      body: data.body,
      type: data.type,
      data: {
        taskId: data.taskId,
        clientId: data.clientId || null,
      },
    },
  });
}

private async taskManagerRecipients(
  tx: any,
  businessId: string,
): Promise<string[]> {
  const [members, business] = await Promise.all([
    tx.business_members.findMany({
      where: {
        business_id: businessId,
        is_active: true,
        OR: [
          { role: { in: MANAGER_ROLES } },
          { is_owner: true },
        ],
      },
      select: { user_id: true },
    }),

    tx.businesses.findUnique({
      where: { id: businessId },
      select: { owner_id: true },
    }),
  ]);

  return [
    ...new Set(
      [
        ...members.map((member: any) => member.user_id),
        business?.owner_id,
      ].filter(Boolean),
    ),
  ];
}

private emitTaskNotifications(
  notifications: any[],
  io?: any,
): void {
  if (!io) return;

  for (const notification of notifications.filter(Boolean)) {
    io.to(`user:${notification.user_id}`).emit(
      'notification',
      {
        ...notification,
        id: String(notification.id),
      },
    );
  }
}

private async loadTask(
  businessId: string,
  taskId: string,
) {
  const task =
    await this.prisma.administrativeTask.findFirst({
      where: { id: taskId, businessId },
    });

  if (!task) {
    throw new NotFoundException('Task not found');
  }

  return task;
}

private serializeDocument(document: any) {
  if (!document) return document;

  const {
    fileUrl: _privateFileUrl,
    ...safeDocument
  } = document;

  const fileSizeBytes =
    document.fileSizeBytes == null
      ? null
      : Number(document.fileSizeBytes);

  return {
    ...safeDocument,
    fileSizeBytes,
    file_name: document.fileName ?? null,
    file_url: null,
    file_size_bytes: fileSizeBytes,
    mime_type: document.mimeType ?? null,
    folder_name: document.folder?.name ?? null,
    version_number: document.versionNumber ?? null,
    document_id: document.documentId ?? null,
    created_at: document.createdAt ?? null,
  };
}

private serializeInvoice(invoice: any) {
  if (!invoice) return invoice;

  return {
    id: invoice.id,
    business_id: invoice.businessId,
    client_id: invoice.clientId,
    client_name:
      invoice.client?.name ?? invoice.clientName ?? null,
    invoice_number: invoice.invoiceNumber,
    status: invoice.status,
    subtotal: Number(invoice.subtotal),
    tax_amount: Number(invoice.taxAmount),
    total_amount: Number(invoice.totalAmount),
    paid_amount: Number(invoice.paidAmount),
    notes: invoice.notes,
    sent_at: invoice.sentAt,
    paid_at: invoice.paidAt,
    created_at: invoice.createdAt,
    items: (invoice.items ?? []).map((item: any) => ({
      id: item.id,
      description: item.description,
      quantity: Number(item.quantity),
      unit_price: Number(item.unitPrice),
      line_total: Number(item.lineTotal),
    })),
  };
}

private computeNextDue(
  obligation: any,
  completedAt: Date,
): Date {
  if (obligation.recurrenceType === 'trailing') {
    return new Date(
      completedAt.getTime() +
        obligation.intervalDays * DAY_MS,
    );
  }

  if (obligation.fixedDayOfMonth) {
    const months = Math.max(
      1,
      Math.round(obligation.intervalDays / 30.4375),
    );

    const date = obligation.nextDueAt;
    const year = date.getUTCFullYear();
    const month = date.getUTCMonth() + months;

    const lastDay = new Date(
      Date.UTC(year, month + 1, 0),
    ).getUTCDate();

    return new Date(
      Date.UTC(
        year,
        month,
        Math.min(
          obligation.fixedDayOfMonth,
          lastDay,
        ),
        date.getUTCHours(),
        date.getUTCMinutes(),
        date.getUTCSeconds(),
        date.getUTCMilliseconds(),
      ),
    );
  }

  return new Date(
    obligation.nextDueAt.getTime() +
      obligation.intervalDays * DAY_MS,
  );
}

private async authorizedDocumentUrl(
  fileUrl: string | null,
  businessId: string,
): Promise<string | null> {
  if (!fileUrl) return fileUrl;

  let parsed: URL;

  try {
    parsed = new URL(fileUrl);
  } catch {
    return fileUrl;
  }

  const bucket = parsed.searchParams.get('bucket');
  const key = parsed.searchParams.get('key');

  if (
    parsed.pathname.endsWith('/api/public-files') &&
    bucket === this.fileBucket &&
    key?.startsWith(`${businessId}/administrative/`)
  ) {
    const secret = process.env.JWT_SECRET;

    if (!secret) {
      throw new ServiceUnavailableException(
        'Document signing is not configured',
      );
    }

    const expires =
      Math.floor(Date.now() / 1000) + 600;

    const signature = crypto
      .createHmac('sha256', secret)
      .update(`${bucket}\n${key}\n${expires}`)
      .digest('hex');

    parsed.searchParams.set('expires', String(expires));
    parsed.searchParams.set('signature', signature);

    return parsed.toString();
  }

  return fileUrl;
}

// ---------------------------------------------------------
// Calendar
// ---------------------------------------------------------

async getCalendar(
  businessId: string,
  user: any,
  membership: any,
  query: any,
) {
  const from = this.parseDateTime(
    String(query.from ?? ''),
    'from',
  );

  const to = this.parseDateTime(
    String(query.to ?? ''),
    'to',
  );

  if (to <= from) {
    throw new BadRequestException(
      'to must be after from',
    );
  }

  const workerScope = this.isManager(membership)
    ? {}
    : { assignedTo: this.getActorId(user) };

  const eventScope = this.isManager(membership)
    ? {}
    : { createdBy: this.getActorId(user) };

  const [tasks, obligations, events] =
    await Promise.all([
      this.prisma.administrativeTask.findMany({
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

      this.prisma.administrativeObligation.findMany({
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

      this.prisma.administrativeCalendarEvent.findMany({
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

// ---------------------------------------------------------
// Client credentials
// ---------------------------------------------------------

async updateClientCredentials(
  businessId: string,
  clientId: string,
  user: any,
  membership: any,
  body: any,
) {
  this.requireManager(membership);

  await this.loadClient(
    businessId,
    clientId,
    this.getActorId(user),
    membership,
    { allowArchived: true },
  );

  const input = body.credentials;

  if (!Array.isArray(input) || input.length > 100) {
    throw new BadRequestException(
      'credentials must be an array with at most 100 entries',
    );
  }

  const credentials = input.map(
    (item: any, index: number) => ({
      id:
        this.optionalText(
          item.id,
          `credentials[${index}].id`,
          80,
        ) || crypto.randomUUID(),

      portal: this.requireText(
        item.portal,
        `credentials[${index}].portal`,
        120,
      ),

      username: this.requireText(
        item.username,
        `credentials[${index}].username`,
        254,
      ),

      password: this.requireText(
        item.password,
        `credentials[${index}].password`,
        1000,
      ),

      notes: this.optionalText(
        item.notes,
        `credentials[${index}].notes`,
        1000,
      ),
    }),
  );

  const encrypted =
    this.encryptCredentials(credentials);

  await this.prisma.$transaction(async (tx) => {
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
      actorId: this.getActorId(user),
      action: 'client.credentials_updated',
      entityType: 'client',
      entityId: clientId,
      metadata: {
        credentialCount: credentials.length,
      },
    });
  });

  return {
    data: {
      saved: true,
      credentialCount: credentials.length,
    },
  };
}

async revealClientCredentials(
  businessId: string,
  clientId: string,
  user: any,
  membership: any,
  body: any,
) {
  this.requireManager(membership);

  await this.loadClient(
    businessId,
    clientId,
    this.getActorId(user),
    membership,
    { allowArchived: true },
  );

  const passcode = this.requireText(
    body.passcode,
    'passcode',
    6,
  );

  if (!/^\d{6}$/.test(passcode)) {
    throw new BadRequestException(
      'passcode must contain exactly six digits',
    );
  }

  const client =
    await this.prisma.administrativeClient.findFirst({
      where: { id: clientId, businessId },
      select: {
        revenueAccessPinHash: true,
        portalCredentials: true,
      },
    });

  if (
    !this.verifyAccessPasscode(
      passcode,
      client?.revenueAccessPinHash ?? null,
    )
  ) {
    await this.logActivity(this.prisma, {
      businessId,
      clientId,
      actorId: this.getActorId(user),
      action: 'client.credentials_reveal_failed',
      entityType: 'client',
      entityId: clientId,
    });

    throw new ForbiddenException('Passcode is incorrect');
  }

  const credentials =
    Array.isArray(client?.portalCredentials) &&
    client.portalCredentials.length === 0
      ? []
      : this.decryptCredentials(
          client?.portalCredentials,
        );

  await this.logActivity(this.prisma, {
    businessId,
    clientId,
    actorId: this.getActorId(user),
    action: 'client.credentials_revealed',
    entityType: 'client',
    entityId: clientId,
    metadata: {
      credentialCount: credentials.length,
    },
  });

  return { data: { credentials } };
}

// ---------------------------------------------------------
// Worker assignment to clients
// ---------------------------------------------------------

async assignWorkerToClient(
  businessId: string,
  clientId: string,
  workerId: string,
  user: any,
  membership: any,
) {
  this.requireManager(membership);

  await this.loadClient(
    businessId,
    clientId,
    this.getActorId(user),
    membership,
  );

  await this.requireWorkerInBusiness(
    businessId,
    workerId,
  );

  await this.prisma.$transaction(async (tx) => {
    await tx.administrativeClientWorker.upsert({
      where: {
        clientId_workerId: { clientId, workerId },
      },
      create: {
        clientId,
        workerId,
        assignedBy: this.getActorId(user),
      },
      update: {},
    });

    await this.logActivity(tx, {
      businessId,
      clientId,
      actorId: this.getActorId(user),
      action: 'client.worker_assigned',
      entityType: 'client',
      entityId: clientId,
      metadata: { workerId },
    });
  });

  return {
    data: { clientId, workerId, assigned: true },
  };
}

async unassignWorkerFromClient(
  businessId: string,
  clientId: string,
  workerId: string,
  user: any,
  membership: any,
) {
  this.requireManager(membership);

  await this.loadClient(
    businessId,
    clientId,
    this.getActorId(user),
    membership,
    { allowArchived: true },
  );

  const removed = await this.prisma.$transaction(
    async (tx) => {
      const result =
        await tx.administrativeClientWorker.deleteMany({
          where: { clientId, workerId },
        });

      if (result.count > 0) {
        await this.logActivity(tx, {
          businessId,
          clientId,
          actorId: this.getActorId(user),
          action: 'client.worker_unassigned',
          entityType: 'client',
          entityId: clientId,
          metadata: { workerId },
        });
      }

      return result.count;
    },
  );

  return {
    data: {
      clientId,
      workerId,
      assigned: false,
      removed,
    },
  };
}

// ---------------------------------------------------------
// Folders
// ---------------------------------------------------------

async getClientFolders(
  businessId: string,
  clientId: string,
  user: any,
  membership: any,
) {
  await this.loadClient(
    businessId,
    clientId,
    this.getActorId(user),
    membership,
    { allowArchived: true },
  );

  const rows =
    await this.prisma.administrativeDocumentFolder.findMany({
      where: { businessId, clientId },
      orderBy: { name: 'asc' },
      take: FOLDER_LIST_CAP + 1,
      select: {
        id: true,
        clientId: true,
        name: true,
        createdAt: true,
        _count: {
          select: { documents: true },
        },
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

async createClientFolder(
  businessId: string,
  clientId: string,
  user: any,
  membership: any,
  body: any,
) {
  this.requireManager(membership);

  await this.loadClient(
    businessId,
    clientId,
    this.getActorId(user),
    membership,
  );

  const name = this.requireText(
    body.name,
    'name',
    120,
  );

  const folder = await this.prisma.$transaction(
    async (tx) => {
      const created =
        await tx.administrativeDocumentFolder.create({
          data: {
            businessId,
            clientId,
            name,
            createdBy: this.getActorId(user),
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
        actorId: this.getActorId(user),
        action: 'folder.created',
        entityType: 'folder',
        entityId: created.id,
      });

      return created;
    },
  );

  return { data: folder };
}

// ---------------------------------------------------------
// Documents
// ---------------------------------------------------------

async getClientDocuments(
  businessId: string,
  clientId: string,
  user: any,
  membership: any,
  query: any,
  pagination: { page: number; limit: number; offset: number },
) {
  await this.loadClient(
    businessId,
    clientId,
    this.getActorId(user),
    membership,
    { allowArchived: true },
  );

  const where: any = { businessId, clientId };

  if (query.folderId !== undefined) {
    where.folderId =
      query.folderId === 'none'
        ? null
        : this.requireUuid(
            String(query.folderId),
            'folderId',
          );
  }

  if (query.status !== undefined) {
    where.status = this.oneOf(
      String(query.status),
      ['stored', ...TASK_STATUSES],
      'status',
    );
  }

  if (typeof query.q === 'string' && query.q.trim()) {
    where.fileName = {
      contains: query.q.trim().slice(0, 100),
      mode: 'insensitive',
    };
  }

  const rows =
    await this.prisma.administrativeDocument.findMany({
      where,
      include: {
        folder: { select: { name: true } },
      },
      orderBy: { createdAt: 'desc' },
      take: pagination.limit + 1,
      skip: pagination.offset,
    });

  const result = this.paged(rows, pagination);

  result.data = result.data.map((row: any) =>
    this.serializeDocument(row),
  );

  return result;
}

async createClientDocument(
  businessId: string,
  clientId: string,
  user: any,
  membership: any,
  entitlement: any,
  body: any,
) {
  const fileName = this.requireText(
    body.fileName,
    'fileName',
    255,
  );

  const fileUrl = this.requireText(
    body.fileUrl,
    'fileUrl',
    MAX_STORED_FILE_URL_LENGTH,
  );

  const mimeType = this.optionalText(
    body.mimeType,
    'mimeType',
    127,
  );

  const size =
    body.fileSizeBytes === undefined ||
    body.fileSizeBytes === null
      ? 0
      : this.intInRange(
          body.fileSizeBytes,
          'fileSizeBytes',
          0,
          Number.MAX_SAFE_INTEGER,
        );

  const folderId = this.optionalUuid(
    body.folderId,
    'folderId',
  );

  await this.loadClient(
    businessId,
    clientId,
    this.getActorId(user),
    membership,
  );

  if (folderId) {
    const folder =
      await this.prisma.administrativeDocumentFolder.findFirst({
        where: {
          id: folderId,
          clientId,
          businessId,
        },
        select: { id: true },
      });

    if (!folder) {
      throw new NotFoundException(
        'Folder not found for this client',
      );
    }
  }

  const document = await this.prisma.$transaction(
    async (tx) => {
      await this.takeStorage(
        tx,
        businessId,
        BigInt(size),
        entitlement.storageGb,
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
            uploadedBy: this.getActorId(user),
          },
        });

      await this.logActivity(tx, {
        businessId,
        clientId,
        actorId: this.getActorId(user),
        action: 'document.uploaded',
        entityType: 'document',
        entityId: created.id,
        metadata: {
          fileName,
          size,
        },
      });

      return created;
    },
  );

  return {
    data: this.serializeDocument(document),
  };
}

async getDocumentVersions(
  businessId: string,
  documentId: string,
  user: any,
  membership: any,
) {
  const document =
    await this.prisma.administrativeDocument.findFirst({
      where: { id: documentId, businessId },
      select: { id: true, clientId: true },
    });

  if (!document) {
    throw new NotFoundException('Document not found');
  }

  await this.loadClient(
    businessId,
    document.clientId,
    this.getActorId(user),
    membership,
    { allowArchived: true },
  );

  const rows =
    await this.prisma.administrativeDocumentVersion.findMany({
      where: { businessId, documentId },
      orderBy: { versionNumber: 'desc' },
      take: FOLDER_LIST_CAP,
    });

  return {
    data: rows.map((row: any) =>
      this.serializeDocument(row),
    ),
  };
}

async createDocumentVersion(
  businessId: string,
  documentId: string,
  user: any,
  membership: any,
  entitlement: any,
  body: any,
) {
  this.requireManager(membership);

  const document =
    await this.prisma.administrativeDocument.findFirst({
      where: { id: documentId, businessId },
    });

  if (!document) {
    throw new NotFoundException('Document not found');
  }

  const fileName = this.requireText(
    body.fileName,
    'fileName',
    255,
  );

  const fileUrl = this.requireText(
    body.fileUrl,
    'fileUrl',
    MAX_STORED_FILE_URL_LENGTH,
  );

  const fileSizeBytes =
    body.fileSizeBytes == null
      ? 0
      : this.intInRange(
          body.fileSizeBytes,
          'fileSizeBytes',
          0,
          Number.MAX_SAFE_INTEGER,
        );

  const mimeType = this.optionalText(
    body.mimeType,
    'mimeType',
    127,
  );

  const action = this.oneOf(
    body.action ?? 'store_as_new_version',
    STORAGE_ACTIONS,
    'action',
  );

  const version = await this.prisma.$transaction(
    async (tx) => {
      await this.takeStorage(
        tx,
        businessId,
        BigInt(fileSizeBytes),
        entitlement.storageGb,
      );

      const latest =
        await tx.administrativeDocumentVersion.findFirst({
          where: { businessId, documentId },
          orderBy: { versionNumber: 'desc' },
          select: { versionNumber: true },
        });

      const created =
        await tx.administrativeDocumentVersion.create({
          data: {
            businessId,
            documentId,
            versionNumber:
              (latest?.versionNumber ?? 0) + 1,
            fileName,
            fileUrl,
            fileSizeBytes: BigInt(fileSizeBytes),
            mimeType,
            createdBy: this.getActorId(user),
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
        actorId: this.getActorId(user),
        action: 'document.version_approved',
        entityType: 'document',
        entityId: documentId,
        metadata: {
          versionId: created.id,
          action,
        },
      });

      return created;
    },
  );

  return {
    data: this.serializeDocument(version),
  };
}

async downloadDocument(
  businessId: string,
  documentId: string,
  user: any,
  membership: any,
) {
  const document =
    await this.prisma.administrativeDocument.findFirst({
      where: { id: documentId, businessId },
      select: {
        id: true,
        clientId: true,
        fileName: true,
        fileUrl: true,
      },
    });

  if (!document) {
    throw new NotFoundException('Document not found');
  }

  await this.loadClient(
    businessId,
    document.clientId,
    this.getActorId(user),
    membership,
    { allowArchived: true },
  );

  await this.logActivity(this.prisma, {
    businessId,
    clientId: document.clientId,
    actorId: this.getActorId(user),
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

async downloadDocumentVersion(
  businessId: string,
  documentId: string,
  versionId: string,
  user: any,
  membership: any,
) {
  const version =
    await this.prisma.administrativeDocumentVersion.findFirst({
      where: {
        id: versionId,
        documentId,
        businessId,
      },
      select: {
        id: true,
        fileName: true,
        fileUrl: true,
      },
    });

  if (!version) {
    throw new NotFoundException(
      'Document version not found',
    );
  }

  const document =
    await this.prisma.administrativeDocument.findFirst({
      where: { id: documentId, businessId },
      select: { clientId: true },
    });

  if (!document) {
    throw new NotFoundException('Document not found');
  }

  await this.loadClient(
    businessId,
    document.clientId,
    this.getActorId(user),
    membership,
    { allowArchived: true },
  );

  await this.logActivity(this.prisma, {
    businessId,
    clientId: document.clientId,
    actorId: this.getActorId(user),
    action: 'document.version_downloaded',
    entityType: 'document',
    entityId: documentId,
    metadata: {
      versionId,
      fileName: version.fileName,
    },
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
  businessId: string,
  documentId: string,
  user: any,
  membership: any,
  body: any,
  io?: any,
) {
  this.requireManager(membership);

  const workerId = this.requireUuid(
    body.workerId,
    'workerId',
  );

  const remark = this.optionalText(
    body.remark,
    'remark',
    1000,
  );

  const dueAt = this.optionalDateTime(
    body.dueAt,
    'dueAt',
  );

  const priority = this.oneOf(
    body.priority ?? 'normal',
    ['low', 'normal', 'high', 'urgent'],
    'priority',
  );

  const document =
    await this.prisma.administrativeDocument.findFirst({
      where: { id: documentId, businessId },
      select: {
        id: true,
        clientId: true,
        fileName: true,
      },
    });

  if (!document) {
    throw new NotFoundException('Document not found');
  }

  await this.requireWorkerInBusiness(
    businessId,
    workerId,
  );

  const link =
    await this.prisma.administrativeClientWorker.findUnique({
      where: {
        clientId_workerId: {
          clientId: document.clientId,
          workerId,
        },
      },
    });

  if (!link) {
    throw new ConflictException(
      'Assign this worker to the client first',
    );
  }

  const result = await this.prisma.$transaction(
    async (tx) => {
      const moved =
        await tx.administrativeDocument.updateMany({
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

      const task =
        await tx.administrativeTask.create({
          data: {
            businessId,
            clientId: document.clientId,
            documentId,
            assignedTo: workerId,
            assignedBy: this.getActorId(user),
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
            assignedWorker: {
              select: { full_name: true },
            },
          },
        });

      await this.logActivity(tx, {
        businessId,
        clientId: document.clientId,
        actorId: this.getActorId(user),
        action: 'document.assigned',
        entityType: 'document',
        entityId: documentId,
        metadata: {
          workerId,
          taskId: task.id,
        },
      });

      const notification =
        await this.createTaskNotification(tx, {
          businessId,
          userId: workerId,
          taskId: task.id,
          clientId: document.clientId,
          title: 'New task assigned',
          body: task.title,
          type: 'administrative_task_assigned',
        });

      return {
        task,
        notifications: [notification],
      };
    },
  );

  this.emitTaskNotifications(
    result.notifications,
    io,
  );

  return { data: result.task };
}

// ---------------------------------------------------------
// Tasks
// ---------------------------------------------------------

async getTasks(
  businessId: string,
  user: any,
  membership: any,
  query: any,
  pagination: { page: number; limit: number; offset: number },
) {
  const where: any = { businessId };

  if (!this.isManager(membership)) {
    where.assignedTo = this.getActorId(user);
  } else if (query.assignedTo !== undefined) {
    where.assignedTo = this.requireUuid(
      String(query.assignedTo),
      'assignedTo',
    );
  }

  if (query.status !== undefined) {
    where.status = this.oneOf(
      String(query.status),
      TASK_STATUSES,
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
      where.status = {
        in: ['assigned', 'in_progress'],
      };
    }
  }

  const rows =
    await this.prisma.administrativeTask.findMany({
      where,
      orderBy: [
        { dueAt: { sort: 'asc', nulls: 'last' } },
        { createdAt: 'desc' },
      ],
      take: pagination.limit + 1,
      skip: pagination.offset,
      include: {
        client: { select: { name: true } },
        assignedWorker: {
          select: { full_name: true },
        },
      },
    });

  return this.paged(rows, pagination);
}

async createTask(
  businessId: string,
  user: any,
  membership: any,
  body: any,
  io?: any,
) {
  const manager = this.isManager(membership);

  const data: any = {
    businessId,
    assignedBy: this.getActorId(user),
    status: 'assigned',
    title: this.requireText(body.title, 'title'),
    remark: this.optionalText(
      body.remark,
      'remark',
      1000,
    ),
    dueAt: this.optionalDateTime(
      body.dueAt,
      'dueAt',
    ),
    priority: this.oneOf(
      body.priority ?? 'normal',
      ['low', 'normal', 'high', 'urgent'],
      'priority',
    ),
  };

  if (manager) {
    data.clientId = this.optionalUuid(
      body.clientId,
      'clientId',
    );

    data.documentId = this.optionalUuid(
      body.documentId,
      'documentId',
    );

    data.assignedTo = this.optionalUuid(
      body.assignedTo,
      'assignedTo',
    );

    if (data.clientId) {
      await this.loadClient(
        businessId,
        data.clientId,
        this.getActorId(user),
        membership,
        { allowArchived: true },
      );
    }

    if (data.documentId) {
      const document =
        await this.prisma.administrativeDocument.findFirst({
          where: {
            id: data.documentId,
            businessId,
          },
          select: { clientId: true },
        });

      if (!document) {
        throw new NotFoundException('Document not found');
      }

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
            select: { clientId: true },
          });

        if (!assignment) {
          throw new ConflictException(
            'Assign this worker to the client first',
          );
        }
      }
    }
  } else {
    // Non-managers can only create their own personal tasks.
    data.assignedTo = this.getActorId(user);
  }

  const result = await this.prisma.$transaction(
    async (tx) => {
      const task =
        await tx.administrativeTask.create({
          data,
        });

      await this.logActivity(tx, {
        businessId,
        clientId: task.clientId,
        actorId: this.getActorId(user),
        action: 'task.created',
        entityType: 'task',
        entityId: task.id,
      });

      const createdTask =
        await tx.administrativeTask.findFirst({
          where: {
            id: task.id,
            businessId,
          },
          include: {
            client: { select: { name: true } },
            assignedWorker: {
              select: { full_name: true },
            },
          },
        });

      const notification =
        data.assignedTo &&
        data.assignedTo !== this.getActorId(user)
          ? await this.createTaskNotification(tx, {
              businessId,
              userId: data.assignedTo,
              taskId: task.id,
              clientId: task.clientId,
              title: 'New task assigned',
              body: task.title,
              type: 'administrative_task_assigned',
            })
          : null;

      return {
        task: createdTask,
        notifications: [notification],
      };
    },
  );

  this.emitTaskNotifications(
    result.notifications,
    io,
  );

  return { data: result.task };
}

async getTaskComments(
  businessId: string,
  taskId: string,
  user: any,
  membership: any,
) {
  const task = await this.loadTask(
    businessId,
    taskId,
  );

  if (
    !this.isManager(membership) &&
    task.assignedTo !== this.getActorId(user)
  ) {
    throw new NotFoundException('Task not found');
  }

  const rows =
    await this.prisma.administrativeTaskComment.findMany({
      where: { businessId, taskId },
      orderBy: { createdAt: 'asc' },
    });

  return { data: rows };
}

async createTaskComment(
  businessId: string,
  taskId: string,
  user: any,
  membership: any,
  body: any,
) {
  const task = await this.loadTask(
    businessId,
    taskId,
  );

  if (
    !this.isManager(membership) &&
    task.assignedTo !== this.getActorId(user)
  ) {
    throw new NotFoundException('Task not found');
  }

  const commentBody = this.requireText(
    body.body,
    'body',
    2000,
  );

  const comment = await this.prisma.$transaction(
    async (tx) => {
      const created =
        await tx.administrativeTaskComment.create({
          data: {
            businessId,
            taskId,
            authorId: this.getActorId(user),
            body: commentBody,
          },
        });

      await this.logActivity(tx, {
        businessId,
        clientId: task.clientId,
        actorId: this.getActorId(user),
        action: 'task.comment_added',
        entityType: 'task',
        entityId: taskId,
      });

      return created;
    },
  );

  return { data: comment };
}

async updateTask(
  businessId: string,
  taskId: string,
  user: any,
  membership: any,
  body: any,
  io?: any,
) {
  const task = await this.loadTask(
    businessId,
    taskId,
  );

  const data: any = {};

  if (this.isManager(membership)) {
    if (body.title !== undefined) {
      data.title = this.requireText(
        body.title,
        'title',
      );
    }

    if (body.remark !== undefined) {
      data.remark = this.optionalText(
        body.remark,
        'remark',
        1000,
      );
    }

    if (body.dueAt !== undefined) {
      data.dueAt = this.optionalDateTime(
        body.dueAt,
        'dueAt',
      );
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
    if (task.assignedTo !== this.getActorId(user)) {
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
    throw new BadRequestException(
      'No valid fields supplied',
    );
  }

  const where: any = {
    id: taskId,
    businessId,
  };

  if (data.status === 'in_progress') {
    where.status = 'assigned';
  }

  const result = await this.prisma.$transaction(
    async (tx) => {
      const updated =
        await tx.administrativeTask.updateMany({
          where,
          data: {
            ...data,
            updatedAt: new Date(),
          },
        });

      if (updated.count === 0) {
        throw new ConflictException(
          'Task is not in a state that allows this change',
        );
      }

      if (
        task.documentId &&
        data.status === 'in_progress'
      ) {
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
        actorId: this.getActorId(user),
        action: 'task.updated',
        entityType: 'task',
        entityId: taskId,
        metadata: {
          fields: Object.keys(data),
        },
      });

      const updatedTask =
        await tx.administrativeTask.findFirst({
          where: { id: taskId, businessId },
        });

      const notification =
        data.assignedTo &&
        data.assignedTo !== task.assignedTo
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

      return {
        task: updatedTask,
        notifications: [notification],
      };
    },
  );

  this.emitTaskNotifications(
    result.notifications,
    io,
  );

  return { data: result.task };
}

async submitTask(
  businessId: string,
  taskId: string,
  user: any,
  body: any,
  io?: any,
) {
  const remark = this.optionalText(
    body.remark,
    'remark',
    1000,
  );

  const task = await this.loadTask(
    businessId,
    taskId,
  );

  if (task.assignedTo !== this.getActorId(user)) {
    throw new ForbiddenException(
      'Only the assigned worker can submit this task',
    );
  }

  let submittedVersion: any = null;

  if (task.documentId) {
    const fileName = this.requireText(
      body.fileName,
      'fileName',
      255,
    );

    const fileUrl = this.requireText(
      body.fileUrl,
      'fileUrl',
      MAX_STORED_FILE_URL_LENGTH,
    );

    const fileSizeBytes = this.intInRange(
      body.fileSizeBytes,
      'fileSizeBytes',
      0,
      Number.MAX_SAFE_INTEGER,
    );

    const mimeType = this.optionalText(
      body.mimeType,
      'mimeType',
      127,
    );

    submittedVersion = {
      fileName,
      fileUrl,
      fileSizeBytes: BigInt(fileSizeBytes),
      mimeType,
    };
  }

  const result = await this.prisma.$transaction(
    async (tx) => {
      let submittedVersionId: string | null = null;

      if (submittedVersion) {
      const documentId = task.documentId;

      if (!documentId) {
        throw new BadRequestException(
          'Task document is missing',
        );
      }

      const latest =
        await tx.administrativeDocumentVersion.findFirst({
          where: {
            businessId,
            documentId,
          },
          orderBy: { versionNumber: 'desc' },
          select: { versionNumber: true },
        });

      const version =
        await tx.administrativeDocumentVersion.create({
          data: {
            businessId,
            documentId,
            versionNumber:
              (latest?.versionNumber ?? 0) + 1,
            ...submittedVersion,
            createdBy: this.getActorId(user),
          },
        });

        submittedVersionId = version.id;
      }

      const updated =
        await tx.administrativeTask.updateMany({
          where: {
            id: taskId,
            businessId,
            assignedTo: this.getActorId(user),
            status: {
              in: ['assigned', 'in_progress'],
            },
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
          where: {
            id: task.documentId,
            businessId,
          },
          data: {
            status: 'submitted',
            updatedAt: new Date(),
          },
        });
      }

      await this.logActivity(tx, {
        businessId,
        clientId: task.clientId,
        actorId: this.getActorId(user),
        action: 'task.submitted',
        entityType: 'task',
        entityId: taskId,
        metadata: { remark },
      });

      const submittedTask =
        await tx.administrativeTask.findFirst({
          where: { id: taskId, businessId },
          include: {
            client: { select: { name: true } },
            assignedWorker: {
              select: { full_name: true },
            },
          },
        });

      const managers =
        await this.taskManagerRecipients(
          tx,
          businessId,
        );

      const notifications = await Promise.all(
        managers
          .filter(
            (id) => id !== this.getActorId(user),
          )
          .map((userId) =>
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

      return {
        task: submittedTask,
        notifications,
      };
    },
  );

  this.emitTaskNotifications(
    result.notifications,
    io,
  );

  return { data: result.task };
}

async reviewTask(
  businessId: string,
  taskId: string,
  user: any,
  membership: any,
  body: any,
  io?: any,
) {
  this.requireManager(membership);

  const decision = this.oneOf(
    body.decision,
    ['approve', 'reject'],
    'decision',
  );

  const remark = this.optionalText(
    body.remark,
    'remark',
    1000,
  );

  let storageAction: string | null = null;

  if (decision === 'approve') {
    storageAction = this.oneOf(
      body.storageAction,
      STORAGE_ACTIONS,
      'storageAction',
    );
  }

  if (decision === 'reject' && !remark) {
    throw new BadRequestException(
      'remark is required when rejecting a task',
    );
  }

  const task = await this.loadTask(
    businessId,
    taskId,
  );

  if (task.status !== 'submitted') {
    throw new ConflictException(
      'Only submitted tasks can be reviewed',
    );
  }

  const result = await this.prisma.$transaction(
    async (tx) => {
      const updated =
        await tx.administrativeTask.updateMany({
          where: {
            id: taskId,
            businessId,
            status: 'submitted',
          },
          data: {
            status:
              decision === 'approve'
                ? 'approved'
                : 'in_progress',
            updatedAt: new Date(),
          },
        });

      if (updated.count === 0) {
        throw new ConflictException(
          'Task has already been reviewed',
        );
      }

      if (task.documentId) {
        if (
          decision === 'approve' &&
          task.submittedVersionId
        ) {
          const version =
            await tx.administrativeDocumentVersion.findFirst({
              where: {
                id: task.submittedVersionId,
                documentId: task.documentId,
                businessId,
              },
            });

          if (!version) {
            throw new NotFoundException(
              'Submitted document version not found',
            );
          }

          if (storageAction === 'replace_original') {
            await tx.administrativeDocument.updateMany({
              where: {
                id: task.documentId,
                businessId,
              },
              data: {
                fileName: version.fileName,
                fileUrl: version.fileUrl,
                fileSizeBytes: version.fileSizeBytes,
                mimeType: version.mimeType,
                status: 'approved',
                updatedAt: new Date(),
              },
            });
          } else {
            await tx.administrativeDocument.updateMany({
              where: {
                id: task.documentId,
                businessId,
              },
              data: {
                status: 'approved',
                updatedAt: new Date(),
              },
            });
          }
        } else {
          await tx.administrativeDocument.updateMany({
            where: {
              id: task.documentId,
              businessId,
            },
            data: {
              status:
                decision === 'approve'
                  ? 'approved'
                  : 'in_progress',
              updatedAt: new Date(),
            },
          });
        }
      }

      await this.logActivity(tx, {
        businessId,
        clientId: task.clientId,
        actorId: this.getActorId(user),
        action:
          decision === 'approve'
            ? 'task.approved'
            : 'task.rejected',
        entityType: 'task',
        entityId: taskId,
        metadata: {
          remark,
          storageAction,
        },
      });

      const reviewedTask =
        await tx.administrativeTask.findFirst({
          where: { id: taskId, businessId },
          include: {
            client: { select: { name: true } },
            assignedWorker: {
              select: { full_name: true },
            },
          },
        });

      const notification =
        task.assignedTo
          ? await this.createTaskNotification(tx, {
              businessId,
              userId: task.assignedTo,
              taskId,
              clientId: task.clientId,
              title:
                decision === 'approve'
                  ? 'Task approved'
                  : 'Task needs more work',
              body:
                decision === 'approve'
                  ? task.title
                  : remark || task.title,
              type:
                decision === 'approve'
                  ? 'administrative_task_approved'
                  : 'administrative_task_rejected',
            })
          : null;

      return {
        task: reviewedTask,
        notifications: [notification],
      };
    },
  );

  this.emitTaskNotifications(
    result.notifications,
    io,
  );

  return { data: result.task };
}

// ---------------------------------------------------------
// Financial entries
// ---------------------------------------------------------

private serializeFinancialEntry(entry: any) {
  return {
    id: entry.id,
    business_id: entry.businessId,
    client_id: entry.clientId,
    client_name: entry.client?.name ?? null,
    invoice_id: entry.invoiceId ?? null,
    entry_type: entry.entryType,
    amount: Number(entry.amount),
    occurred_at: entry.occurredAt,
    description: entry.description,
    created_at: entry.createdAt,
  };
}

async getFinancialEntries(
  businessId: string,
  membership: any,
  query: any,
  pagination: { page: number; limit: number; offset: number },
) {
  this.requireManager(membership);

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
      include: {
        client: { select: { name: true } },
      },
      orderBy: { occurredAt: 'desc' },
      take: pagination.limit + 1,
      skip: pagination.offset,
    });

  const result = this.paged(rows, pagination);

  result.data = result.data.map((entry: any) =>
    this.serializeFinancialEntry(entry),
  );

  return result;
}

async createFinancialEntry(
  businessId: string,
  user: any,
  membership: any,
  body: any,
) {
  this.requireManager(membership);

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

  const clientId = this.optionalUuid(
    body.client_id,
    'client_id',
  );

  if (clientId) {
    await this.loadClient(
      businessId,
      clientId,
      this.getActorId(user),
      membership,
    );
  }

  const entry = await this.prisma.$transaction(
    async (tx) => {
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
            createdBy: this.getActorId(user),
          },
        });

      await this.logActivity(tx, {
        businessId,
        clientId,
        actorId: this.getActorId(user),
        action: `financial_entry.${entryType}`,
        entityType: 'financial_entry',
        entityId: created.id,
        metadata: { amount },
      });

      return created;
    },
  );

  return { data: entry };
}

async updateFinancialEntry(
  businessId: string,
  entryId: string,
  user: any,
  membership: any,
  body: any,
) {
  this.requireManager(membership);

  const current =
    await this.prisma.administrativeFinancialEntry.findFirst({
      where: { id: entryId, businessId },
    });

  if (!current) {
    throw new NotFoundException(
      'Financial entry not found',
    );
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
      await this.loadClient(
        businessId,
        data.clientId,
        this.getActorId(user),
        membership,
      );
    }
  }

  if (Object.keys(data).length === 0) {
    throw new BadRequestException(
      'No valid fields supplied',
    );
  }

  const entry = await this.prisma.$transaction(
    async (tx) => {
      await tx.administrativeFinancialEntry.updateMany({
        where: { id: entryId, businessId },
        data,
      });

      await this.logActivity(tx, {
        businessId,
        clientId: data.clientId ?? current.clientId,
        actorId: this.getActorId(user),
        action: 'financial_entry.updated',
        entityType: 'financial_entry',
        entityId: entryId,
        metadata: {
          fields: Object.keys(data),
        },
      });

      return tx.administrativeFinancialEntry.findFirst({
        where: { id: entryId, businessId },
        include: {
          client: { select: { name: true } },
        },
      });
    },
  );

  if (!entry) {
    throw new NotFoundException(
      'Financial entry not found',
    );
  }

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

// ---------------------------------------------------------
// Invoices
// ---------------------------------------------------------

async getInvoices(
  businessId: string,
  membership: any,
  pagination: { page: number; limit: number; offset: number },
) {
  this.requireManager(membership);

  const rows =
    await this.prisma.administrativeInvoice.findMany({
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

  result.data = result.data.map((invoice: any) =>
    this.serializeInvoice(invoice),
  );

  return result;
}

async createInvoice(
  businessId: string,
  user: any,
  membership: any,
  body: any,
) {
  this.requireManager(membership);

  const clientId = this.requireUuid(
    body.client_id,
    'client_id',
  );

  await this.loadClient(
    businessId,
    clientId,
    this.getActorId(user),
    membership,
  );

  if (
    !Array.isArray(body.items) ||
    body.items.length === 0 ||
    body.items.length > 100
  ) {
    throw new BadRequestException(
      'items must contain between 1 and 100 entries',
    );
  }

  const items = body.items.map(
    (item: any, index: number) => {
      const quantity = Number(item.quantity);
      const unitPrice = Number(item.unit_price);

      if (
        !Number.isFinite(quantity) ||
        quantity <= 0
      ) {
        throw new BadRequestException(
          `items[${index}].quantity must be greater than zero`,
        );
      }

      if (
        !Number.isFinite(unitPrice) ||
        unitPrice < 0
      ) {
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
    },
  );

  const subtotal = items.reduce(
    (sum: number, item: any) =>
      sum + item.lineTotal,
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

  const invoice = await this.prisma.$transaction(
    async (tx) => {
      const created =
        await tx.administrativeInvoice.create({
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
            notes: this.optionalText(
              body.notes,
              'notes',
              4000,
            ),
            createdBy: this.getActorId(user),
            items: {
              create: items,
            },
          },
          include: {
            client: { select: { name: true } },
            items: true,
          },
        });

      await this.logActivity(tx, {
        businessId,
        clientId,
        actorId: this.getActorId(user),
        action: 'invoice.created',
        entityType: 'invoice',
        entityId: created.id,
        metadata: {
          invoiceNumber: created.invoiceNumber,
          totalAmount,
        },
      });

      return created;
    },
  );

  return {
    data: this.serializeInvoice(invoice),
  };
}

async getInvoice(
  businessId: string,
  invoiceId: string,
  membership: any,
) {
  this.requireManager(membership);

  const invoice =
    await this.prisma.administrativeInvoice.findFirst({
      where: { id: invoiceId, businessId },
      include: {
        client: { select: { name: true } },
        items: true,
      },
    });

  if (!invoice) {
    throw new NotFoundException('Invoice not found');
  }

  // The Express route returns the serialized invoice directly.
  return this.serializeInvoice(invoice);
}

async sendInvoice(
  businessId: string,
  invoiceId: string,
  user: any,
  membership: any,
) {
  this.requireManager(membership);

  const invoice = await this.prisma.$transaction(
    async (tx) => {
      const updated =
        await tx.administrativeInvoice.updateMany({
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
        throw new ConflictException(
          'Only draft invoices can be sent',
        );
      }

      await this.logActivity(tx, {
        businessId,
        actorId: this.getActorId(user),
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
    },
  );

  return {
    data: this.serializeInvoice(invoice),
  };
}

async voidInvoice(
  businessId: string,
  invoiceId: string,
  user: any,
  membership: any,
) {
  this.requireManager(membership);

  const invoice = await this.prisma.$transaction(
    async (tx) => {
      const result =
        await tx.administrativeInvoice.updateMany({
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

      if (result.count === 0) {
        throw new ConflictException(
          'This invoice can no longer be voided',
        );
      }

      await this.logActivity(tx, {
        businessId,
        actorId: this.getActorId(user),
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
    },
  );

  return {
    data: this.serializeInvoice(invoice),
  };
}

async recordInvoicePayment(
  businessId: string,
  invoiceId: string,
  user: any,
  membership: any,
  body: any,
) {
  this.requireManager(membership);

  const amount = Number(body.amount);

  if (!Number.isFinite(amount) || amount <= 0) {
    throw new BadRequestException(
      'amount must be greater than zero',
    );
  }

  const invoice = await this.prisma.$transaction(
    async (tx) => {
      const current =
        await tx.administrativeInvoice.findFirst({
          where: { id: invoiceId, businessId },
        });

      if (!current) {
        throw new NotFoundException(
          'Invoice not found',
        );
      }

      if (!['sent', 'paid'].includes(current.status)) {
        throw new ConflictException(
          'Only sent invoices can receive payments',
        );
      }

      const paidAmount =
        Number(current.paidAmount) + amount;

      if (
        paidAmount >
        Number(current.totalAmount) + 0.005
      ) {
        throw new BadRequestException(
          'Payment exceeds the remaining invoice balance',
        );
      }

      const fullyPaid =
        paidAmount >=
        Number(current.totalAmount) - 0.005;

      const updated =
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
          createdBy: this.getActorId(user),
        },
      });

      await this.logActivity(tx, {
        businessId,
        clientId: current.clientId,
        actorId: this.getActorId(user),
        action: 'invoice.payment_recorded',
        entityType: 'invoice',
        entityId: invoiceId,
        metadata: {
          amount,
          paidAmount,
        },
      });

      return tx.administrativeInvoice.findFirst({
        where: {
          id: updated.id,
          businessId,
        },
        include: {
          client: { select: { name: true } },
          items: true,
        },
      });
    },
  );

  return {
    data: this.serializeInvoice(invoice),
  };
}

async emailInvoice(
  businessId: string,
  invoiceId: string,
  user: any,
  membership: any,
  body: any,
  sendMail?: (options: any) => Promise<any>,
) {
  this.requireManager(membership);

  if (typeof sendMail !== 'function') {
    throw new ServiceUnavailableException(
      'Invoice email delivery is not configured',
    );
  }

  const to = this.requireText(
    body.email,
    'email',
    254,
  );

  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(to)) {
    throw new BadRequestException('email is invalid');
  }

  const invoice =
    await this.prisma.administrativeInvoice.findFirst({
      where: { id: invoiceId, businessId },
      include: {
        client: { select: { name: true } },
        items: true,
      },
    });

  if (!invoice) {
    throw new NotFoundException('Invoice not found');
  }

  const escapeHtml = (value: any) =>
    String(value ?? '').replace(
      /[&<>"']/g,
      (char) =>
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

  await sendMail({
    to,
    subject: `Invoice ${invoice.invoiceNumber}`,
    html: `
      <p>Hello ${escapeHtml(invoice.client?.name)},</p>
      <p>Invoice ${escapeHtml(
        invoice.invoiceNumber,
      )} for NGN ${Number(
        invoice.totalAmount,
      ).toFixed(2)}.</p>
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
    actorId: this.getActorId(user),
    action: 'invoice.emailed',
    entityType: 'invoice',
    entityId: invoiceId,
    metadata: { to },
  });

  return {
    data: {
      id: invoiceId,
      sent: true,
    },
  };
}

// ---------------------------------------------------------
// Obligations
// ---------------------------------------------------------

async getObligations(
  businessId: string,
  user: any,
  membership: any,
  query: any,
  pagination: { page: number; limit: number; offset: number },
) {
  const where: any = {
    businessId,
    isActive: query.active === 'false' ? false : true,
  };

  if (!this.isManager(membership)) {
    where.assignedTo = this.getActorId(user);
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
                ({
                  '24h': 1,
                  '3d': 3,
                  '7d': 7,
                }[due] as number) *
                  DAY_MS,
            ),
          };
  }

  const rows =
    await this.prisma.administrativeObligation.findMany({
      where,
      include: {
        client: { select: { name: true } },
      },
      orderBy: { nextDueAt: 'asc' },
      take: pagination.limit + 1,
      skip: pagination.offset,
    });

  return this.paged(rows, pagination);
}

async createObligation(
  businessId: string,
  user: any,
  membership: any,
  body: any,
) {
  this.requireManager(membership);

  const clientId = this.requireUuid(
    body.clientId,
    'clientId',
  );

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

  const data = {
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
    createdBy: this.getActorId(user),
  };

  await this.loadClient(
    businessId,
    clientId,
    this.getActorId(user),
    membership,
  );

  if (data.assignedTo) {
    await this.requireWorkerInBusiness(
      businessId,
      data.assignedTo,
    );
  }

  const obligation = await this.prisma.$transaction(
    async (tx) => {
      const created =
        await tx.administrativeObligation.create({
          data,
          include: {
            client: { select: { name: true } },
          },
        });

      await this.logActivity(tx, {
        businessId,
        clientId,
        actorId: this.getActorId(user),
        action: 'obligation.created',
        entityType: 'obligation',
        entityId: created.id,
      });

      return created;
    },
  );

  return { data: obligation };
}

async completeObligation(
  businessId: string,
  obligationId: string,
  user: any,
  membership: any,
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
    !this.isManager(membership) &&
    obligation.assignedTo !== this.getActorId(user)
  ) {
    throw new NotFoundException('Obligation not found');
  }

  if (
    expectedDueAt &&
    expectedDueAt.getTime() !==
      obligation.nextDueAt.getTime()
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

  const updated = await this.prisma.$transaction(
    async (tx) => {
      const result =
        await tx.administrativeObligation.updateMany({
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
        actorId: this.getActorId(user),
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
        where: {
          id: obligationId,
          businessId,
        },
      });
    },
  );

  return { data: updated };
}

// ---------------------------------------------------------
// Activity log
// ---------------------------------------------------------

async getActivity(
  businessId: string,
  membership: any,
  query: any,
  pagination: { page: number; limit: number; offset: number },
) {
  this.requireManager(membership);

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


  // ---------------------------------------------------------
  // Subscription entitlement
  // ---------------------------------------------------------

  invalidateEntitlement(businessId?: string): void {
    if (businessId) {
      this.entitlementCache.delete(businessId);
    } else {
      this.entitlementCache.clear();
    }
  }

  private async loadEntitlement(businessId: string) {
    const business = await this.prisma.businesses.findUnique({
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

    if (
      !business ||
      business.is_deleted ||
      business.is_active === false
    ) {
      throw new NotFoundException('Business not found');
    }

    if (
      business.business_type !== 'administrative' &&
      business.subscription_family !== 'administrative'
    ) {
      throw new ForbiddenException(
        'Administrative Services is not enabled for this business',
      );
    }

    if (business.is_restricted) {
      throw new ForbiddenException('This business is restricted');
    }

    const planMatch = PLAN_ID_RE.exec(
      String(business.subscription_plan || ''),
    );

    const tier = planMatch
      ? planMatch[1]
      : String(business.subscription_tier || '').toLowerCase();

    const limits = TIER_LIMITS[tier];

    const endDate = business.subscription_end_date;

    const subscriptionLive =
      business.is_subscription_active === true &&
      (!endDate ||
        endDate.getTime() + GRACE_DAYS * DAY_MS > Date.now());

    if (!limits || !subscriptionLive) {
      throw new HttpException(
        'No active administrative subscription for this business',
        HttpStatus.PAYMENT_REQUIRED,
      );
    }

    return {
      tier,
      expiresAt: endDate,
      ...limits,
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

    if (
      result.expiresAt &&
      result.expiresAt.getTime() + GRACE_DAYS * DAY_MS <= now
    ) {
      throw new HttpException(
        'No active administrative subscription for this business',
        HttpStatus.PAYMENT_REQUIRED,
      );
    }

    return result;
  }

  // ---------------------------------------------------------
  // Usage counters
  // ---------------------------------------------------------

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
        limit === null
          ? { businessId }
          : {
              businessId,
              clientCount: { lt: limit },
            },
      data: {
        clientCount: { increment: 1 },
      },
    });

    if (result.count === 0) {
      const usage =
        await tx.administrativeUsage.findUnique({
          where: { businessId },
        });

      throw new ConflictException({
        error: "Your plan's clients limit has been reached",
        limit_type: 'clients',
        limit,
        current_usage: usage?.clientCount ?? 0,
      });
    }
  }

  private async releaseClientSlot(
    tx: any,
    businessId: string,
  ) {
    await tx.administrativeUsage.updateMany({
      where: {
        businessId,
        clientCount: { gt: 0 },
      },
      data: {
        clientCount: { decrement: 1 },
      },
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
      limitGb === null
        ? { businessId }
        : {
            businessId,
            storageBytes: {
              lte: BigInt(limitGb) * GIB - bytes,
            },
          };

    const result = await tx.administrativeUsage.updateMany({
      where,
      data: {
        storageBytes: { increment: bytes },
      },
    });

    if (result.count === 0) {
      const usage =
        await tx.administrativeUsage.findUnique({
          where: { businessId },
        });

      throw new ConflictException({
        error: "Your plan's storage limit has been reached",
        limit_type: 'storage',
        limit: limitGb === null
          ? null
          : Number(BigInt(limitGb) * GIB),
        current_usage: Number(usage?.storageBytes ?? 0n),
      });
    }
  }

  // ---------------------------------------------------------
  // Activity logging
  // ---------------------------------------------------------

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

  // ---------------------------------------------------------
  // Client and worker access
  // ---------------------------------------------------------

  private async loadClient(
    businessId: string,
    clientId: string,
    userId: string,
    membership: any,
    options: { allowArchived?: boolean } = {},
    tx: any = this.prisma,
  ) {
    const where: any = {
      id: clientId,
      businessId,
    };

    if (!options.allowArchived) {
      where.archivedAt = null;
    }

    if (!this.isManager(membership)) {
      where.workers = {
        some: { workerId: userId },
      };
    }

    const client = await tx.administrativeClient.findFirst({
      where,
      select: CLIENT_SELECT,
    });

    if (!client) {
      throw new NotFoundException('Client not found');
    }

    return client;
  }

  private async requireWorkerInBusiness(
    businessId: string,
    workerId: string,
    tx: any = this.prisma,
  ) {
    const worker = await tx.workers.findFirst({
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

  // ---------------------------------------------------------
  // Dashboard
  // ---------------------------------------------------------

  async getDashboard(
    businessId: string,
    user: any,
    membership: any,
    entitlement: any,
  ) {
    const manager = this.isManager(membership);
    const assignee = manager ? null : this.getActorId(user);

    const [
      usage,
      staffCount,
      clientCount,
      financialTotals,
      obligationBuckets,
      taskBuckets,
      dueSoon,
    ] = (await Promise.all([
      this.prisma.administrativeUsage.findUnique({
        where: { businessId },
      }),

      this.prisma.workers.count({
        where: {
          business_id: businessId,
          is_active: true,
        },
      }),

      this.prisma.administrativeClient.count({
        where: {
          businessId,
          archivedAt: null,
        },
      }),

      this.prisma.administrativeFinancialEntry.groupBy({
        by: ['entryType'],
        where: { businessId },
        _sum: { amount: true },
      }),

      this.prisma.$queryRaw`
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

      this.prisma.$queryRaw`
        SELECT
          COUNT(*) FILTER (
            WHERE status = 'submitted'
          )::int AS "awaitingReview",
          COUNT(*) FILTER (
            WHERE status IN ('assigned','in_progress')
            AND due_at < now()
          )::int AS "overdue",
          COUNT(*) FILTER (
            WHERE status IN ('assigned','in_progress')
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

      this.prisma.administrativeObligation.findMany({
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
    ])) as any[];

    const financial = Object.fromEntries(
      financialTotals.map((row) => [
        row.entryType,
        Number(row._sum.amount ?? 0),
      ]),
    );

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
            usedBytes: Number(usage?.storageBytes ?? 0n),
            limitGb: entitlement.storageGb,
          },
          clients: {
            used: usage?.clientCount ?? 0,
            limit: entitlement.clientLimit,
          },
          staff: {
            used: staffCount,
            limit: entitlement.staffLimit,
          },
        },
        obligations: {
          ...(obligationBuckets[0] ?? {}),
          next: dueSoon,
        },
        tasks: taskBuckets[0] ?? {},
      },
    };
  }

  // ---------------------------------------------------------
  // List clients
  // ---------------------------------------------------------

  async getClients(
    businessId: string,
    user: any,
    membership: any,
    query: any,
    pagination: { page: number; limit: number; offset: number },
  ) {
    const where: any = { businessId };

    const status =
      query.status === undefined
        ? 'active'
        : this.oneOf(
            String(query.status),
            ['active', 'archived', 'all'],
            'status',
          );

    if (status === 'active') {
      where.archivedAt = null;
    }

    if (status === 'archived') {
      where.archivedAt = { not: null };
    }

    if (!this.isManager(membership)) {
      where.workers = {
        some: { workerId: this.getActorId(user) },
      };
    } else if (query.workerId !== undefined) {
      where.workers = {
        some: {
          workerId: this.requireUuid(
            String(query.workerId),
            'workerId',
          ),
        },
      };
    }

    if (typeof query.q === 'string' && query.q.trim()) {
      const search = query.q.trim().slice(0, 100);

      where.OR = [
        {
          name: {
            contains: search,
            mode: 'insensitive',
          },
        },
        {
          companyName: {
            contains: search,
            mode: 'insensitive',
          },
        },
        {
          location: {
            contains: search,
            mode: 'insensitive',
          },
        },
      ];
    }

    if (
      typeof query.location === 'string' &&
      query.location.trim()
    ) {
      where.location = {
        contains: query.location.trim().slice(0, 100),
        mode: 'insensitive',
      };
    }

    const rows =
      await this.prisma.administrativeClient.findMany({
        where,
        select: {
          ...CLIENT_SELECT,
          _count: {
            select: {
              workers: true,
              documents: true,
            },
          },
        },
        orderBy: { name: 'asc' },
        take: pagination.limit + 1,
        skip: pagination.offset,
      });

    return this.paged(rows, pagination);
  }

  // ---------------------------------------------------------
  // Staffing
  // ---------------------------------------------------------

  async getStaffing(
    businessId: string,
    membership: any,
  ) {
    this.requireManager(membership);

    const workers = await this.prisma.workers.findMany({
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

    const workerIds = workers.map((worker) => worker.id);

    if (workerIds.length === 0) {
      return { data: [] };
    }

    const [links, tasks] = await Promise.all([
      this.prisma.administrativeClientWorker.findMany({
        where: {
          workerId: { in: workerIds },
        },
        select: {
          workerId: true,
          clientId: true,
        },
      }),

      this.prisma.administrativeTask.findMany({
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
    const tasksByWorker = new Map<string, number>();

    for (const link of links) {
      const ids =
        clientsByWorker.get(link.workerId) || new Set<string>();

      ids.add(link.clientId);
      clientsByWorker.set(link.workerId, ids);
    }

    for (const task of tasks) {
      if (task.assignedTo) {
        tasksByWorker.set(
          task.assignedTo,
          (tasksByWorker.get(task.assignedTo) || 0) + 1,
        );
      }
    }

    return {
      data: workers.map((worker) => {
        const assignedClients =
          clientsByWorker.get(worker.id) || new Set<string>();

        return {
          ...worker,
          assigned_client_ids: [...assignedClients],
          assigned_client_count: assignedClients.size,
          open_task_count: tasksByWorker.get(worker.id) || 0,
        };
      }),
    };
  }

  // ---------------------------------------------------------
  // Create calendar event
  // ---------------------------------------------------------

  async createCalendarEvent(
    businessId: string,
    user: any,
    membership: any,
    body: any,
  ) {
    const actorId = this.getActorId(user);

    const clientId = this.optionalUuid(
      body.clientId,
      'clientId',
    );

    if (clientId) {
      await this.loadClient(
        businessId,
        clientId,
        actorId,
        membership,
      );
    }

    return this.prisma.$transaction(async (tx) => {
      const event =
        await tx.administrativeCalendarEvent.create({
          data: {
            businessId,
            clientId,
            title: this.requireText(body.title, 'title'),
            description: this.optionalText(
              body.description,
              'description',
              2000,
            ),
            startsAt: this.parseDateTime(
              body.startsAt,
              'startsAt',
            ),
            createdBy: actorId,
          },
        });

      await this.logActivity(tx, {
        businessId,
        clientId,
        actorId,
        action: 'calendar_event.created',
        entityType: 'calendar_event',
        entityId: event.id,
      });

      return { data: event };
    });
  }

  // ---------------------------------------------------------
  // Create client
  // ---------------------------------------------------------

  async createClient(
    businessId: string,
    user: any,
    membership: any,
    entitlement: any,
    body: any,
  ) {
    this.requireManager(membership);

    const actorId = this.getActorId(user);

    const data = {
      name: this.requireText(body.name, 'name'),
      companyName: this.optionalText(
        body.companyName,
        'companyName',
      ),
      location: this.optionalText(
        body.location,
        'location',
      ),
      contactAddress: this.optionalText(
        body.contactAddress,
        'contactAddress',
        500,
      ),
    };

    return this.prisma.$transaction(async (tx) => {
      await this.takeClientSlot(
        tx,
        businessId,
        entitlement.clientLimit,
      );

      const client =
        await tx.administrativeClient.create({
          data: {
            businessId,
            createdBy: actorId,
            ...data,
          },
          select: CLIENT_SELECT,
        });

      await this.logActivity(tx, {
        businessId,
        clientId: client.id,
        actorId,
        action: 'client.created',
        entityType: 'client',
        entityId: client.id,
      });

      return { data: client };
    });
  }

  // ---------------------------------------------------------
  // Get client
  // ---------------------------------------------------------

  async getClient(
    businessId: string,
    clientId: string,
    user: any,
    membership: any,
  ) {
    const client = await this.loadClient(
      businessId,
      clientId,
      this.getActorId(user),
      membership,
      { allowArchived: true },
    );

    const workers =
      await this.prisma.administrativeClientWorker.findMany({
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

    return {
      data: {
        ...client,
        workers,
      },
    };
  }

  // ---------------------------------------------------------
  // Client security status
  // ---------------------------------------------------------

  async getClientSecurity(
    businessId: string,
    clientId: string,
    user: any,
    membership: any,
  ) {
    this.requireManager(membership);

    await this.loadClient(
      businessId,
      clientId,
      this.getActorId(user),
      membership,
      { allowArchived: true },
    );

    const client =
      await this.prisma.administrativeClient.findFirst({
        where: { id: clientId, businessId },
        select: {
          revenueAccessPinHash: true,
          portalCredentials: true,
        },
      });

    const credentials = client?.portalCredentials as any;

    return {
      data: {
        hasPasscode: Boolean(
          client?.revenueAccessPinHash,
        ),
        hasCredentials: Boolean(
          credentials &&
          credentials.version === 1 &&
          credentials.ciphertext,
        ),
      },
    };
  }

  // ---------------------------------------------------------
  // Rotate client security passcode
  // ---------------------------------------------------------

  private hashAccessPasscode(passcode: string): string {
    const salt = crypto.randomBytes(16).toString('hex');

    const hash = crypto
      .scryptSync(passcode, salt, 32)
      .toString('hex');

    return `scrypt$${salt}$${hash}`;
  }

  async rotateClientPasscode(
    businessId: string,
    clientId: string,
    user: any,
    membership: any,
  ) {
    this.requireManager(membership);

    const actorId = this.getActorId(user);

    await this.loadClient(
      businessId,
      clientId,
      actorId,
      membership,
      { allowArchived: true },
    );

    const passcode = String(
      crypto.randomInt(0, 1000000),
    ).padStart(6, '0');

    await this.prisma.$transaction(async (tx) => {
      await tx.administrativeClient.updateMany({
        where: {
          id: clientId,
          businessId,
        },
        data: {
          revenueAccessPinHash:
            this.hashAccessPasscode(passcode),
          updatedAt: new Date(),
        },
      });

      await this.logActivity(tx, {
        businessId,
        clientId,
        actorId,
        action: 'client.passcode_rotated',
        entityType: 'client',
        entityId: clientId,
      });
    });

    return {
      data: { passcode },
    };
  }

  // ---------------------------------------------------------
  // Update client
  // ---------------------------------------------------------

  async updateClient(
    businessId: string,
    clientId: string,
    user: any,
    membership: any,
    body: any,
  ) {
    this.requireManager(membership);

    const actorId = this.getActorId(user);
    const data: any = {};

    if (body.name !== undefined) {
      data.name = this.requireText(body.name, 'name');
    }

    if (body.companyName !== undefined) {
      data.companyName = this.optionalText(
        body.companyName,
        'companyName',
      );
    }

    if (body.location !== undefined) {
      data.location = this.optionalText(
        body.location,
        'location',
      );
    }

    if (body.contactAddress !== undefined) {
      data.contactAddress = this.optionalText(
        body.contactAddress,
        'contactAddress',
        500,
      );
    }

    if (Object.keys(data).length === 0) {
      throw new BadRequestException(
        'No valid fields supplied',
      );
    }

    return this.prisma.$transaction(async (tx) => {
      const result =
        await tx.administrativeClient.updateMany({
          where: {
            id: clientId,
            businessId,
          },
          data: {
            ...data,
            updatedAt: new Date(),
          },
        });

      if (result.count === 0) {
        throw new NotFoundException('Client not found');
      }

      await this.logActivity(tx, {
        businessId,
        clientId,
        actorId,
        action: 'client.updated',
        entityType: 'client',
        entityId: clientId,
        metadata: {
          fields: Object.keys(data),
        },
      });

      const client =
        await tx.administrativeClient.findFirst({
          where: {
            id: clientId,
            businessId,
          },
          select: CLIENT_SELECT,
        });

      return { data: client };
    });
  }

  // ---------------------------------------------------------
  // Archive client
  // ---------------------------------------------------------

  async archiveClient(
    businessId: string,
    clientId: string,
    user: any,
    membership: any,
  ) {
    this.requireManager(membership);

    const actorId = this.getActorId(user);

    await this.prisma.$transaction(async (tx) => {
      const result =
        await tx.administrativeClient.updateMany({
          where: {
            id: clientId,
            businessId,
            archivedAt: null,
          },
          data: {
            archivedAt: new Date(),
          },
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
        actorId,
        action: 'client.archived',
        entityType: 'client',
        entityId: clientId,
      });
    });

    return {
      data: {
        id: clientId,
        archived: true,
      },
    };
  }

  // ---------------------------------------------------------
  // Restore client
  // ---------------------------------------------------------

  async restoreClient(
    businessId: string,
    clientId: string,
    user: any,
    membership: any,
    entitlement: any,
  ) {
    this.requireManager(membership);

    const actorId = this.getActorId(user);

    await this.prisma.$transaction(async (tx) => {
      const result =
        await tx.administrativeClient.updateMany({
          where: {
            id: clientId,
            businessId,
            archivedAt: { not: null },
          },
          data: {
            archivedAt: null,
          },
        });

      if (result.count === 0) {
        throw new NotFoundException(
          'Archived client not found',
        );
      }

      await this.takeClientSlot(
        tx,
        businessId,
        entitlement.clientLimit,
      );

      await this.logActivity(tx, {
        businessId,
        clientId,
        actorId,
        action: 'client.restored',
        entityType: 'client',
        entityId: clientId,
      });
    });

    return {
      data: {
        id: clientId,
        archived: false,
      },
    };
  }
  
}
