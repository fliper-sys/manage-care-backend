import * as crypto from 'crypto';
import { BadRequestException, ConflictException, HttpException, HttpStatus, ServiceUnavailableException } from '@nestjs/common';
import { DAY_MS, MANAGER_ROLES } from './administrative.constants';

export class AdministrativeHttpException extends HttpException {
  constructor(statusCode: number, message: string, extra?: Record<string, any>) {
    super(
      extra ? { message, ...extra } : message,
      statusCode,
    );
  }
}

export function limitError(
  limitType: string,
  limit: number | bigint | null,
  current: number | bigint,
) {
  return new AdministrativeHttpException(
    HttpStatus.CONFLICT,
    `Your plan's ${limitType} limit has been reached`,
    {
      limit_type: limitType,
      limit: limit == null ? null : Number(limit),
      current_usage: Number(current),
    },
  );
}

const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export const isUuid = (value: unknown): value is string =>
  typeof value === 'string' && UUID_RE.test(value);

export function requireUuid(value: unknown, name: string): string {
  if (!isUuid(value)) {
    throw new BadRequestException(`${name} must be a valid id`);
  }
  return value;
}

export function optionalUuid(value: unknown, name: string): string | null {
  if (value === undefined || value === null || value === '') return null;
  return requireUuid(value, name);
}

export function requireText(
  value: unknown,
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

export function optionalText(
  value: unknown,
  name: string,
  max = 2000,
): string | null {
  if (value === undefined || value === null || value === '') return null;
  return requireText(value, name, max);
}

export function parseDateTime(value: unknown, name: string): Date {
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

export function optionalDateTime(
  value: unknown,
  name: string,
): Date | null {
  if (value === undefined || value === null || value === '') return null;
  return parseDateTime(value, name);
}

export function intInRange(
  value: unknown,
  name: string,
  min: number,
  max: number,
): number {
  if (
    !Number.isInteger(value) ||
    (value as number) < min ||
    (value as number) > max
  ) {
    throw new BadRequestException(
      `${name} must be a whole number from ${min} to ${max}`,
    );
  }

  return value as number;
}

export function oneOf<T extends string>(
  value: unknown,
  allowed: readonly T[],
  name: string,
): T {
  if (!allowed.includes(value as T)) {
    throw new BadRequestException(
      `${name} must be one of: ${allowed.join(', ')}`,
    );
  }

  return value as T;
}

export function isManager(req: any): boolean {
  const membership = req.businessMembership;

  if (!membership) return false;

  return (
    Boolean(membership.is_owner) ||
    MANAGER_ROLES.includes(
      String(membership.role || '').trim().toLowerCase(),
    )
  );
}

export function requireManager(req: any): void {
  if (!isManager(req)) {
    throw new AdministrativeHttpException(
      HttpStatus.FORBIDDEN,
      'Owner or admin access required',
    );
  }
}

export function getUserId(req: any): string {
  return req.user.id;
}

export function paged<T>(
  rows: T[],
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

export function serializeUsage(usage: any) {
  return {
    storageBytes: usage ? Number(usage.storageBytes) : 0,
    clientCount: usage ? usage.clientCount : 0,
  };
}

export function serializeDocument(document: any) {
  if (!document) return document;

  const { fileUrl: _privateFileUrl, ...safeDocument } = document;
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

export function serializeInvoice(invoice: any) {
  if (!invoice) return invoice;

  return {
    id: invoice.id,
    business_id: invoice.businessId,
    client_id: invoice.clientId,
    client_name: invoice.client?.name ?? invoice.clientName ?? null,
    invoice_number: invoice.invoiceNumber,
    status: invoice.status,
    currency: invoice.currency,
    issue_date: invoice.issueDate,
    due_date: invoice.dueDate,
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

export function credentialEncryptionKey(): Buffer {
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

export function encryptCredentials(credentials: any[]) {
  const iv = crypto.randomBytes(12);

  const cipher = crypto.createCipheriv(
    'aes-256-gcm',
    credentialEncryptionKey(),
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

export function decryptCredentials(envelope: any): any[] {
  if (!envelope || envelope.version !== 1) {
    throw new ConflictException(
      'Stored credentials must be re-entered to enable encrypted storage',
    );
  }

  const decipher = crypto.createDecipheriv(
    'aes-256-gcm',
    credentialEncryptionKey(),
    Buffer.from(envelope.iv, 'base64'),
  );

  decipher.setAuthTag(Buffer.from(envelope.authTag, 'base64'));

  const plaintext = Buffer.concat([
    decipher.update(Buffer.from(envelope.ciphertext, 'base64')),
    decipher.final(),
  ]).toString('utf8');

  const parsed = JSON.parse(plaintext);

  if (!Array.isArray(parsed)) {
    throw new HttpException(
      'Stored credential data is invalid',
      HttpStatus.INTERNAL_SERVER_ERROR,
    );
  }

  return parsed;
}

export function hashAccessPasscode(
  passcode: string,
  salt = crypto.randomBytes(16).toString('hex'),
) {
  const hash = crypto.scryptSync(passcode, salt, 32).toString('hex');
  return `scrypt$${salt}$${hash}`;
}

export function verifyAccessPasscode(
  passcode: string,
  stored: unknown,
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
  return crypto.timingSafeEqual(actual, Buffer.from(hash, 'hex'));
}

export function addMonthsOnDay(
  date: Date,
  months: number,
  day: number,
): Date {
  const year = date.getUTCFullYear();
  const month = date.getUTCMonth() + months;
  const lastDay = new Date(Date.UTC(year, month + 1, 0)).getUTCDate();

  return new Date(
    Date.UTC(
      year,
      month,
      Math.min(day, lastDay),
      date.getUTCHours(),
      date.getUTCMinutes(),
      date.getUTCSeconds(),
      date.getUTCMilliseconds(),
    ),
  );
}

export function computeNextDue(obligation: any, completedAt: Date): Date {
  if (obligation.recurrenceType === 'trailing') {
    return new Date(
      completedAt.getTime() + obligation.intervalDays * DAY_MS,
    );
  }

  if (obligation.fixedDayOfMonth) {
    const months = Math.max(
      1,
      Math.round(obligation.intervalDays / 30.4375),
    );

    return addMonthsOnDay(
      obligation.nextDueAt,
      months,
      obligation.fixedDayOfMonth,
    );
  }

  return new Date(
    obligation.nextDueAt.getTime() +
      obligation.intervalDays * DAY_MS,
  );
}