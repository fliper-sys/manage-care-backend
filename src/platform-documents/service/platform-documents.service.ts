import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { randomUUID } from 'crypto';
import { PrismaService } from '@app/common';
import {
  ADMIN_ONLY_FIELDS,
  CREATE_DEFAULTS,
  PLATFORM_COLLECTIONS,
} from '../collections';

export interface Caller {
  id: string;
  email?: string | null;
}

export function isPlatformAdmin(user: Caller): boolean {
  const configured =
    process.env.PLATFORM_ADMIN_EMAILS || process.env.PLATFORM_ADMIN_EMAIL || '';
  const allowed = configured
    .split(',')
    .map((v) => v.trim().toLowerCase())
    .filter(Boolean);
  return allowed.includes(String(user.email ?? '').toLowerCase());
}

interface Row {
  id: string;
  data: Prisma.JsonValue;
  owner_id: string | null;
  created_at: Date;
  updated_at: Date;
}

function out(r: Row) {
  const data =
    r.data && typeof r.data === 'object' && !Array.isArray(r.data)
      ? r.data
      : {};
  return {
    ...(data as Record<string, unknown>),
    id: r.id,
    owner_id: r.owner_id,
    created_at: r.created_at,
    updated_at: r.updated_at,
  };
}

@Injectable()
export class PlatformDocumentsService {
  constructor(private readonly prisma: PrismaService) {}

  private check(collection: string) {
    if (!PLATFORM_COLLECTIONS.has(collection)) {
      throw new NotFoundException(`Unknown collection "${collection}"`);
    }
  }

  /** Drops the fields a non-admin is not allowed to set. */
  private strip(
    collection: string,
    data: Record<string, unknown>,
    caller: Caller,
  ) {
    if (isPlatformAdmin(caller)) return data;
    const blocked = new Set(ADMIN_ONLY_FIELDS[collection] ?? []);
    return Object.fromEntries(
      Object.entries(data).filter(([k]) => !blocked.has(k)),
    );
  }

  private ownerWhere(caller: Caller): Prisma.platform_documentsWhereInput {
    return isPlatformAdmin(caller) ? {} : { owner_id: caller.id };
  }

  async list(
    collection: string,
    caller: Caller,
    opts: { where?: string; limit?: string; offset?: string },
  ) {
    this.check(collection);
    const take = Math.min(
      Math.max(parseInt(opts.limit ?? '', 10) || 500, 1),
      2000,
    );
    const skip = Math.max(parseInt(opts.offset ?? '', 10) || 0, 0);

    const filters: Prisma.platform_documentsWhereInput[] = [];
    if (opts.where) {
      let parsed: unknown;
      try {
        parsed = JSON.parse(opts.where);
      } catch {
        throw new BadRequestException('where must be a JSON object');
      }
      if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
        throw new BadRequestException('where must be a JSON object');
      }
      for (const [field, value] of Object.entries(parsed)) {
        if (!/^[A-Za-z0-9_]{1,64}$/.test(field)) {
          throw new BadRequestException(`Bad field name "${field}"`);
        }
        if (
          value !== null &&
          !['string', 'number', 'boolean'].includes(typeof value)
        ) {
          throw new BadRequestException('where supports plain values only');
        }
        filters.push({
          data: {
            path: [field],
            equals: (value ?? Prisma.JsonNull) as Prisma.InputJsonValue,
          },
        });
      }
    }

    const rows = await this.prisma.platform_documents.findMany({
      where: { collection, ...this.ownerWhere(caller), AND: filters },
      orderBy: { created_at: 'desc' },
      take,
      skip,
    });
    return rows.map(out);
  }

  async get(collection: string, id: string, caller: Caller) {
    this.check(collection);
    const row = await this.prisma.platform_documents.findFirst({
      where: { collection, id, ...this.ownerWhere(caller) },
    });
    if (!row) throw new NotFoundException('Document not found');
    return out(row);
  }

  async create(
    collection: string,
    caller: Caller,
    id: string | undefined,
    data: Record<string, unknown>,
  ) {
    this.check(collection);
    const docId = id ?? randomUUID();
    const clean = {
      ...this.strip(collection, data, caller),
      ...(isPlatformAdmin(caller) ? {} : CREATE_DEFAULTS[collection] ?? {}),
    };
    try {
      const row = await this.prisma.platform_documents.create({
        data: {
          collection,
          id: docId,
          owner_id: caller.id,
          data: clean as Prisma.InputJsonValue,
        },
      });
      return out(row);
    } catch (e) {
      if ((e as { code?: string }).code === 'P2002') {
        throw new ConflictException('A document with this id already exists');
      }
      throw e;
    }
  }

  /** Firestore .set(): create or replace. Replacing keeps admin-set fields. */
  async set(
    collection: string,
    id: string,
    caller: Caller,
    data: Record<string, unknown>,
  ) {
    this.check(collection);
    const existing = await this.prisma.platform_documents.findUnique({
      where: { collection_id: { collection, id } },
    });
    if (!existing) return this.create(collection, caller, id, data);
    if (!isPlatformAdmin(caller) && existing.owner_id !== caller.id) {
      throw new NotFoundException('Document not found');
    }
    const admin = isPlatformAdmin(caller);
    const kept =
      !admin && existing.data && typeof existing.data === 'object'
        ? Object.fromEntries(
            Object.entries(existing.data as Record<string, unknown>).filter(
              ([k]) => (ADMIN_ONLY_FIELDS[collection] ?? []).includes(k),
            ),
          )
        : {};
    const row = await this.prisma.platform_documents.update({
      where: { collection_id: { collection, id } },
      data: {
        data: {
          ...this.strip(collection, data, caller),
          ...kept,
        } as Prisma.InputJsonValue,
        updated_at: new Date(),
      },
    });
    return out(row);
  }

  /** Firestore .update() / set(merge): shallow merge into the existing fields. */
  async merge(
    collection: string,
    id: string,
    caller: Caller,
    data: Record<string, unknown>,
  ) {
    this.check(collection);
    return this.prisma.$transaction(async (tx) => {
      const key = { collection_id: { collection, id } };
      const existing = await tx.platform_documents.findUnique({ where: key });
      if (
        !existing ||
        (!isPlatformAdmin(caller) && existing.owner_id !== caller.id)
      ) {
        throw new NotFoundException('Document not found');
      }
      const base =
        existing.data &&
        typeof existing.data === 'object' &&
        !Array.isArray(existing.data)
          ? (existing.data as Record<string, unknown>)
          : {};
      const row = await tx.platform_documents.update({
        where: key,
        data: {
          data: {
            ...base,
            ...this.strip(collection, data, caller),
          } as Prisma.InputJsonValue,
          updated_at: new Date(),
        },
      });
      return out(row);
    });
  }

  async remove(collection: string, id: string, caller: Caller) {
    this.check(collection);
    if (!isPlatformAdmin(caller)) {
      throw new ForbiddenException('Only a platform admin can delete these');
    }
    const res = await this.prisma.platform_documents.deleteMany({
      where: { collection, id },
    });
    if (res.count === 0) throw new NotFoundException('Document not found');
    return { deleted: true };
  }
}
