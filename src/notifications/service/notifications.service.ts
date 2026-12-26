import {
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '@app/common';
import { PushService } from './push.service';
import {
  RegisterDeviceDto,
  SendNotificationDto,
} from '../dto/notifications.dto';

type Row = { id: bigint; [k: string]: unknown };

/** BigInt ids cannot be JSON-serialised; expose them as numbers. */
const out = <T extends Row>(n: T) => ({ ...n, id: Number(n.id) });

@Injectable()
export class NotificationsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly push: PushService,
  ) {}

  // ── Devices ────────────────────────────────────────────

  /** The caller's registered devices. The push token itself is never returned. */
  async listDevices(userId: string) {
    const rows = await this.prisma.device_tokens.findMany({
      where: { user_id: userId },
      orderBy: { last_seen: 'desc' },
      select: {
        device_id: true,
        platform: true,
        device_name: true,
        last_seen: true,
        created_at: true,
      },
    });
    return { data: rows };
  }

  /** Turns push delivery on or off for the caller's account. */
  async setPushEnabled(userId: string, enabled: boolean) {
    await this.prisma.profiles.update({
      where: { id: userId },
      data: { push_enabled: enabled },
    });
    return { push_enabled: enabled };
  }

  /** Registered for the caller only; a client-supplied user id is ignored. */
  async registerDevice(userId: string, dto: RegisterDeviceDto) {
    try {
      const device = await this.prisma.device_tokens.upsert({
        where: { device_id: dto.device_id },
        create: {
          device_id: dto.device_id,
          user_id: userId,
          platform: dto.platform ?? 'mobile',
          device_name: dto.device_name ?? null,
          last_seen: new Date(),
          fcm_token: dto.fcm_token ?? null,
        },
        update: {
          user_id: userId,
          ...(dto.platform ? { platform: dto.platform } : {}),
          ...(dto.device_name ? { device_name: dto.device_name } : {}),
          ...(dto.fcm_token ? { fcm_token: dto.fcm_token } : {}),
          last_seen: new Date(),
        },
      });
      return { message: 'Device registered', device };
    } catch (e) {
      // device_tokens is keyed to owner profiles; worker accounts live in
      // another table, so the foreign key rejects them. Not fatal for the app.
      if (
        e instanceof Prisma.PrismaClientKnownRequestError &&
        e.code === 'P2003'
      ) {
        return {
          message: 'Device not registered for this account type',
          registered: false,
        };
      }
      throw e;
    }
  }

  async unregisterDevice(userId: string, deviceId: string) {
    const existing = await this.prisma.device_tokens.findUnique({
      where: { device_id: deviceId },
      select: { user_id: true },
    });
    if (!existing) throw new NotFoundException('Device not found');
    if (existing.user_id !== userId) {
      throw new ForbiddenException('You do not own this device');
    }
    await this.prisma.device_tokens.delete({ where: { device_id: deviceId } });
    return { message: 'Device unregistered', device_id: deviceId };
  }

  // ── Sending ────────────────────────────────────────────

  private async isMember(userId: string, businessId: string) {
    const [membership, owned] = await Promise.all([
      this.prisma.business_members.findFirst({
        where: { user_id: userId, business_id: businessId, is_active: true },
        select: { id: true },
      }),
      this.prisma.businesses.findFirst({
        where: { id: businessId, owner_id: userId },
        select: { id: true },
      }),
    ]);
    return !!(membership || owned);
  }

  /**
   * With a business: the sender must belong to it AND the recipient must too,
   * so a member cannot push messages to arbitrary users.
   * Without one: callers may only notify themselves.
   */
  async send(userId: string, dto: SendNotificationDto) {
    let target = userId;

    if (dto.business_id) {
      if (!(await this.isMember(userId, dto.business_id))) {
        throw new ForbiddenException('You are not a member of this business');
      }
      target = dto.user_id ?? userId;
      if (
        target !== userId &&
        !(await this.isMember(target, dto.business_id))
      ) {
        throw new ForbiddenException(
          'Recipient is not a member of this business',
        );
      }
    }

    const notification = await this.prisma.notifications.create({
      data: {
        user_id: target,
        business_id: dto.business_id ?? null,
        title: dto.title,
        body: dto.body,
        type: dto.type ?? 'general',
        data: (dto.data ?? undefined) as Prisma.InputJsonValue | undefined,
      },
    });
    const devices = await this.prisma.device_tokens.count({
      where: { user_id: target },
    });

    const pushed = await this.push.pushToUsers([target], {
      title: dto.title,
      body: dto.body,
      data: { type: dto.type ?? 'general', ...(dto.data ?? {}) },
    });

    return {
      message: 'Notification sent',
      notification: out(notification),
      devices_online: devices,
      push_sent: pushed.sent,
    };
  }

  /**
   * Server-side notification for a user (no membership check: callers are
   * trusted code such as payments or scheduled jobs). Stores the record and
   * pushes it. Never throws.
   */
  async notifyUser(
    userId: string,
    n: {
      title: string;
      body: string;
      type: string;
      businessId?: string | null;
      data?: Record<string, unknown>;
    },
  ) {
    try {
      await this.prisma.notifications.create({
        data: {
          user_id: userId,
          business_id: n.businessId ?? null,
          title: n.title,
          body: n.body,
          type: n.type,
          data: (n.data ?? undefined) as Prisma.InputJsonValue | undefined,
        },
      });
      await this.push.pushToUsers([userId], {
        title: n.title,
        body: n.body,
        data: { type: n.type, ...(n.data ?? {}) },
      });
    } catch {
      // Notifications are best-effort.
    }
  }

  // ── Reading ────────────────────────────────────────────

  private own(userId: string, paramUserId: string) {
    if (userId !== paramUserId) {
      throw new ForbiddenException(
        'You can only access your own notifications',
      );
    }
  }

  async unread(userId: string, paramUserId: string, limit?: number) {
    this.own(userId, paramUserId);
    const rows = await this.prisma.notifications.findMany({
      where: { user_id: userId, is_read: false },
      orderBy: { created_at: 'desc' },
      take: Math.min(100, limit || 50),
    });
    return rows.map(out);
  }

  async list(
    userId: string,
    paramUserId: string,
    opts: { limit?: number; offset?: number; unreadOnly?: boolean },
  ) {
    this.own(userId, paramUserId);
    const limit = Math.min(100, opts.limit || 50);
    const offset = Math.max(0, opts.offset || 0);
    const where: Prisma.notificationsWhereInput = {
      user_id: userId,
      ...(opts.unreadOnly ? { is_read: false } : {}),
    };
    const [total, rows] = await Promise.all([
      this.prisma.notifications.count({ where }),
      this.prisma.notifications.findMany({
        where,
        orderBy: { created_at: 'desc' },
        take: limit,
        skip: offset,
      }),
    ]);
    return {
      data: rows.map(out),
      pagination: {
        total,
        limit,
        offset,
        remaining: Math.max(0, total - (offset + limit)),
      },
    };
  }

  async markRead(userId: string, id: number) {
    const res = await this.prisma.notifications.updateMany({
      where: { id: BigInt(id), user_id: userId },
      data: { is_read: true, read_at: new Date() },
    });
    if (res.count === 0) throw new NotFoundException('Notification not found');
    const notification = await this.prisma.notifications.findUnique({
      where: { id: BigInt(id) },
    });
    return {
      message: 'Notification marked as read',
      notification: notification && out(notification),
    };
  }

  async markAllRead(userId: string, paramUserId: string) {
    this.own(userId, paramUserId);
    const res = await this.prisma.notifications.updateMany({
      where: { user_id: userId, is_read: false },
      data: { is_read: true, read_at: new Date() },
    });
    return {
      message: `${res.count} notification(s) marked as read`,
      count: res.count,
    };
  }

  async remove(userId: string, id: number) {
    const res = await this.prisma.notifications.deleteMany({
      where: { id: BigInt(id), user_id: userId },
    });
    if (res.count === 0) throw new NotFoundException('Notification not found');
    return { message: 'Notification deleted', id };
  }
}
