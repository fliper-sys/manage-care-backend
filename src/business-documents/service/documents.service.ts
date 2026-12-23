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
import { ALLOWED_COLLECTIONS, MANAGER_ONLY_WRITE } from '../collections';

export interface Membership {
  role?: string | null;
  is_owner?: boolean;
}

function isManager(m?: Membership) {
  const role = (m?.role ?? '').toLowerCase();
  return !!m?.is_owner || ['owner', 'admin', 'manager'].includes(role);
}

interface Row {
  id: string;
  data: Prisma.JsonValue;
  created_at: Date;
  updated_at: Date;
}

/** Same shape the app got from Firestore: the fields plus an id. */
function out(r: Row) {
  const data =
    r.data && typeof r.data === 'object' && !Array.isArray(r.data)
      ? r.data
      : {};
  return {
    ...(data as Record<string, unknown>),
    id: r.id,
    created_at: r.created_at,
    updated_at: r.updated_at,
  };
}

@Injectable()
export class DocumentsService {
  constructor(private readonly prisma: PrismaService) {}

  private check(collection: string) {
    if (!ALLOWED_COLLECTIONS.has(collection)) {
      throw new NotFoundException(`Unknown collection "${collection}"`);
    }
  }

  private checkWrite(collection: string, m?: Membership) {
    this.check(collection);
    if (MANAGER_ONLY_WRITE.has(collection) && !isManager(m)) {
      throw new ForbiddenException(
        'Only the owner or a manager can change this',
      );
    }
  }

  async list(
    businessId: string,
    collection: string,
    opts: { where?: string; limit?: string; offset?: string },
  ) {
    this.check(collection);
    const take = Math.min(
      Math.max(parseInt(opts.limit ?? '', 10) || 500, 1),
      2000,
    );
    const skip = Math.max(parseInt(opts.offset ?? '', 10) || 0, 0);

    const filters: Prisma.business_documentsWhereInput[] = [];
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

    const rows = await this.prisma.business_documents.findMany({
      where: { business_id: businessId, collection, AND: filters },
      orderBy: { created_at: 'desc' },
      take,
      skip,
    });
    return rows.map(out);
  }

  async get(businessId: string, collection: string, id: string) {
    this.check(collection);
    const row = await this.prisma.business_documents.findUnique({
      where: {
        business_id_collection_id: { business_id: businessId, collection, id },
      },
    });
    if (!row) throw new NotFoundException('Document not found');
    return out(row);
  }

  async create(
    businessId: string,
    collection: string,
    userId: string,
    id: string | undefined,
    data: Record<string, unknown>,
    m?: Membership,
  ) {
    this.checkWrite(collection, m);
    const docId = id ?? randomUUID();
    try {
      const row = await this.prisma.business_documents.create({
        data: {
          business_id: businessId,
          collection,
          id: docId,
          data: data as Prisma.InputJsonValue,
          created_by: userId,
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

  /** Firestore .set(): create or replace. */
  async set(
    businessId: string,
    collection: string,
    id: string,
    userId: string,
    data: Record<string, unknown>,
    m?: Membership,
  ) {
    this.checkWrite(collection, m);
    const row = await this.prisma.business_documents.upsert({
      where: {
        business_id_collection_id: { business_id: businessId, collection, id },
      },
      create: {
        business_id: businessId,
        collection,
        id,
        data: data as Prisma.InputJsonValue,
        created_by: userId,
      },
      update: { data: data as Prisma.InputJsonValue, updated_at: new Date() },
    });
    return out(row);
  }

  /** Firestore .update() / set(merge): shallow merge into the existing fields. */
  async merge(
    businessId: string,
    collection: string,
    id: string,
    data: Record<string, unknown>,
    m?: Membership,
  ) {
    this.checkWrite(collection, m);
    return this.prisma.$transaction(async (tx) => {
      const key = {
        business_id_collection_id: { business_id: businessId, collection, id },
      };
      const existing = await tx.business_documents.findUnique({ where: key });
      if (!existing) throw new NotFoundException('Document not found');
      const base =
        existing.data &&
        typeof existing.data === 'object' &&
        !Array.isArray(existing.data)
          ? (existing.data as Record<string, unknown>)
          : {};
      const row = await tx.business_documents.update({
        where: key,
        data: {
          data: { ...base, ...data } as Prisma.InputJsonValue,
          updated_at: new Date(),
        },
      });
      return out(row);
    });
  }

  async remove(
    businessId: string,
    collection: string,
    id: string,
    m?: Membership,
  ) {
    this.check(collection);
    if (!isManager(m)) {
      throw new ForbiddenException(
        'Only the owner or a manager can delete records',
      );
    }
    const res = await this.prisma.business_documents.deleteMany({
      where: { business_id: businessId, collection, id },
    });
    if (res.count === 0) throw new NotFoundException('Document not found');
    return { deleted: true };
  }
}
