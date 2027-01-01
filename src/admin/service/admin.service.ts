import {
  Injectable,
  NotFoundException,
  BadRequestException,
  ForbiddenException,
  UnauthorizedException,
} from '@nestjs/common';
import { PrismaService } from '@app/common';
import * as bcrypt from 'bcryptjs';

const REVENUE_STATUSES = [
  'approved',
  'completed',
  'paid',
  'successful',
  'success',
];

const RECOVERY_WINDOW_MS = 30 * 24 * 60 * 60 * 1000;

type AdminUser = {
  id: string;
  email?: string;
};

@Injectable()
export class AdminService {
  constructor(private readonly prisma: PrismaService) {}

  // ─── Database helpers ──────────────────────────────

  private async query<T = any>(
    sql: string,
    ...params: any[]
  ): Promise<T[]> {
    return this.prisma.$queryRawUnsafe<T[]>(sql, ...params);
  }

  private async execute(
    sql: string,
    ...params: any[]
  ): Promise<number> {
    return this.prisma.$executeRawUnsafe(sql, ...params);
  }

  private async first<T = any>(
    sql: string,
    ...params: any[]
  ): Promise<T> {
    const rows = await this.query<T>(sql, ...params);

    if (!rows.length) {
      throw new NotFoundException('Record not found');
    }

    return rows[0];
  }

  private omitPasswordHash(row: any) {
    if (!row) return row;

    const { password_hash, ...clean } = row;
    return clean;
  }

  private pickColumns(
    body: Record<string, any>,
    allowed: Record<string, string>,
  ) {
    const sets: string[] = [];
    const values: any[] = [];

    for (const [inputKey, column] of Object.entries(allowed)) {
      if (Object.prototype.hasOwnProperty.call(body, inputKey)) {
        values.push(body[inputKey]);
        sets.push(`${column} = $${values.length}`);
      }
    }

    return { sets, values };
  }

  private parseToolingCost(value: any): number | null | undefined {
    if (value == null) return null;

    if (
      typeof value !== 'number' &&
      typeof value !== 'string'
    ) {
      return undefined;
    }

    if (typeof value === 'string' && !value.trim()) {
      return undefined;
    }

    const cost = Number(value);

    return Number.isFinite(cost) && cost >= 0
      ? cost
      : undefined;
  }

  // ─── Platform admin authorization ──────────────────

  validatePlatformAdmin(user: AdminUser) {
    const configured =
      process.env.PLATFORM_ADMIN_EMAILS ||
      process.env.PLATFORM_ADMIN_EMAIL;

    const allowedEmails = (configured || '')
      .split(',')
      .map(email => email.trim().toLowerCase())
      .filter(Boolean);

    if (!allowedEmails.includes(String(user?.email || '').toLowerCase())) {
      throw new ForbiddenException('Platform admin access required');
    }
  }

  // ─── Dashboard ─────────────────────────────────────

  async getDashboard() {
    const [
      businessStats,
      userCount,
      workerCount,
      revenueStats,
      pendingSubscriptions,
      marketers,
      businesses,
      users,
    ] = await Promise.all([
      this.first<any>(`
        SELECT
          COUNT(*)::INTEGER AS total_businesses,
          COUNT(*) FILTER (
            WHERE COALESCE(is_active, true) = true
              AND COALESCE(is_subscription_active, false) = true
              AND (
                subscription_end_date IS NULL
                OR subscription_end_date > NOW()
              )
              AND COALESCE(is_restricted, false) = false
          )::INTEGER AS active_subscriptions,
          COUNT(*) FILTER (
            WHERE COALESCE(is_restricted, false) = true
              OR restriction_status IN (
                'restricted', 'suspended', 'blocked'
              )
          )::INTEGER AS restricted_businesses
        FROM businesses
      `),

      this.first<any>(
        'SELECT COUNT(*)::INTEGER AS total FROM profiles',
      ),

      this.first<any>(
        'SELECT COUNT(*)::INTEGER AS total FROM workers',
      ),

      this.first<any>(`
        SELECT
          COALESCE(
            SUM(amount) FILTER (
              WHERE status = ANY($1)
            ), 0
          )::DECIMAL(12,2) AS total_revenue,
          COUNT(*)::INTEGER AS total_transactions,
          COUNT(*) FILTER (
            WHERE status IN (
              'pending', 'submitted', 'awaiting_approval'
            )
          )::INTEGER AS pending_payments
        FROM payment_transactions
      `, REVENUE_STATUSES),

      this.first<any>(`
        SELECT COUNT(*)::INTEGER AS total
        FROM subscription_requests
        WHERE status IN (
          'pending',
          'submitted',
          'awaiting_approval',
          'awaiting_payment'
        )
      `),

      this.first<any>(
        'SELECT COUNT(*)::INTEGER AS total FROM app_marketers',
      ),

      this.query(`
        SELECT
          b.*,
          p.full_name AS owner_name,
          COUNT(w.id)::INTEGER AS total_workers
        FROM businesses b
        LEFT JOIN profiles p ON p.id = b.owner_id
        LEFT JOIN workers w ON w.business_id = b.id
        GROUP BY b.id, p.full_name
        ORDER BY b.created_at DESC
      `),

      this.query(`
        SELECT
          p.id,
          p.email,
          p.full_name,
          p.phone_number,
          p.current_business_id,
          NULL::UUID AS business_id,
          'profile' AS type,
          'profiles' AS table_source,
          false AS is_worker,
          p.is_active,
          p.created_at,
          p.updated_at,
          b.name AS business_name,
          b.subscription_tier,
          b.is_subscription_active,
          b.is_restricted AS business_restricted,
          b.restriction_reason AS business_restriction_reason
        FROM profiles p
        LEFT JOIN businesses b ON b.id = p.current_business_id

        UNION ALL

        SELECT
          w.id,
          w.email,
          w.full_name,
          w.phone AS phone_number,
          w.business_id AS current_business_id,
          w.business_id,
          'worker' AS type,
          'workers' AS table_source,
          true AS is_worker,
          w.is_active,
          w.created_at,
          w.updated_at,
          b.name AS business_name,
          b.subscription_tier,
          b.is_subscription_active,
          b.is_restricted AS business_restricted,
          b.restriction_reason AS business_restriction_reason
        FROM workers w
        LEFT JOIN businesses b ON b.id = w.business_id
        ORDER BY created_at DESC NULLS LAST
      `),
    ]);

    return {
      stats: {
        totalBusinesses: businessStats.total_businesses || 0,
        activeSubscriptions: businessStats.active_subscriptions || 0,
        restrictedBusinesses: businessStats.restricted_businesses || 0,
        totalRevenue: Number(revenueStats.total_revenue || 0),
        totalTransactions: revenueStats.total_transactions || 0,
        pendingPayments: revenueStats.pending_payments || 0,
        pendingSubscriptionApprovals: pendingSubscriptions.total || 0,
        totalMarketers: marketers.total || 0,
        activeUsers:
          (userCount.total || 0) + (workerCount.total || 0),
      },
      usersCount: userCount.total || 0,
      workersCount: workerCount.total || 0,
      businesses,
      users,
    };
  }

  // ─── Business management ───────────────────────────

  async getBusiness(id: string) {
    return this.first(`
      SELECT
        b.*,
        p.full_name AS owner_name,
        COUNT(w.id)::INTEGER AS total_workers
      FROM businesses b
      LEFT JOIN profiles p ON p.id = b.owner_id
      LEFT JOIN workers w ON w.business_id = b.id
      WHERE b.id = $1
      GROUP BY b.id, p.full_name
    `, id);
  }

  async updateBusiness(id: string, body: any) {
    const allowed = {
      name: 'name',
      businessName: 'name',
      businessType: 'business_type',
      address: 'address',
      phone: 'phone',
      email: 'email',
      ownerName: 'owner_name',
      currency: 'currency',
      businessClass: 'business_class',
      maxWorkers: 'max_workers',
      features: 'features',
      isActive: 'is_active',
      subscriptionTier: 'subscription_tier',
      subscriptionPlan: 'subscription_plan',
      subscriptionStartDate: 'subscription_start_date',
      subscriptionEndDate: 'subscription_end_date',
      isSubscriptionActive: 'is_subscription_active',
      isRestricted: 'is_restricted',
      restrictionStatus: 'restriction_status',
      restrictionReason: 'restriction_reason',
    };

    const { sets, values } = this.pickColumns(body, allowed);

    if (!sets.length) {
      throw new BadRequestException(
        'No supported business fields supplied',
      );
    }

    values.push(id);

    return this.first(`
      UPDATE businesses
      SET ${sets.join(', ')}, updated_at = NOW()
      WHERE id = $${values.length}
      RETURNING *
    `, ...values);
  }

  async removeBusinessMember(businessId: string, userId: string) {
    return this.prisma.$transaction(async tx => {
      const workers = await tx.$queryRawUnsafe<any[]>(`
        UPDATE workers
        SET is_active = false, updated_at = NOW()
        WHERE id = $1 AND business_id = $2
        RETURNING id
      `, userId, businessId);

      await tx.$executeRawUnsafe(`
        DELETE FROM business_members
        WHERE user_id = $1 AND business_id = $2
      `, userId, businessId);

      await tx.$executeRawUnsafe(`
        UPDATE profiles
        SET current_business_id = NULL, updated_at = NOW()
        WHERE id = $1 AND current_business_id = $2
      `, userId, businessId);

      return {
        userId,
        businessId,
        removed: true,
        wasWorker: workers.length > 0,
      };
    });
  }

  async setBusinessRestriction(
    id: string,
    dto: any,
    adminId: string,
  ) {
    const restricted =
      typeof dto.restricted === 'string'
        ? dto.restricted.toLowerCase() === 'true'
        : Boolean(dto.restricted);

    const reason = restricted
      ? dto.reason || 'Access restricted by admin.'
      : null;

    const status = restricted ? 'restricted' : 'active';

    const business = await this.first(`
      UPDATE businesses
      SET
        is_restricted = $1,
        restriction_status = $2,
        restriction_reason = $3,
        restricted_at = CASE WHEN $1 THEN NOW() ELSE NULL END,
        restricted_by = CASE WHEN $1 THEN $4::uuid ELSE NULL END,
        restriction_lifted_at = CASE WHEN $1 THEN NULL ELSE NOW() END,
        is_active = CASE WHEN $1 THEN false ELSE true END,
        updated_at = NOW()
      WHERE id = $5
      RETURNING *
    `, restricted, status, reason, adminId || null, id);

    await this.execute(`
      INSERT INTO admin_notifications
        (type, title, message, data, created_by)
      VALUES ($1, $2, $3, $4, $5)
    `,
      'business_restriction',
      restricted ? 'Business Restricted' : 'Business Restored',
      restricted
        ? 'Business was restricted by admin.'
        : 'Business access was restored by admin.',
      { businessId: id, restricted, reason },
      adminId || null,
    );

    return business;
  }

  // ─── Admin notification feed ──────────────────────────

  listAdminNotifications(unreadOnly: boolean) {
    return this.query(
      `SELECT id, type, title, message, data, is_read, created_at
         FROM admin_notifications
        ${unreadOnly ? 'WHERE is_read IS NOT TRUE' : ''}
        ORDER BY created_at DESC
        LIMIT 200`,
    );
  }

  async markAdminNotificationRead(id: string) {
    await this.execute(
      `UPDATE admin_notifications SET is_read = true WHERE id = $1::uuid`,
      id,
    );
    return { success: true };
  }

  async markAllAdminNotificationsRead() {
    await this.execute(
      `UPDATE admin_notifications SET is_read = true WHERE is_read IS NOT TRUE`,
    );
    return { success: true };
  }

  async deleteAdminNotification(id: string) {
    await this.execute(
      `DELETE FROM admin_notifications WHERE id = $1::uuid`,
      id,
    );
    return { success: true };
  }

  async deleteReadAdminNotifications() {
    await this.execute(`DELETE FROM admin_notifications WHERE is_read = true`);
    return { success: true };
  }

  async deleteBusiness(id: string, adminId: string, reason?: string) {
    const deadline = new Date(Date.now() + RECOVERY_WINDOW_MS);

    const business = await this.first(`
      UPDATE businesses
      SET
        is_deleted = true,
        is_active = false,
        deleted_at = NOW(),
        deleted_by_id = $1,
        deleted_by_type = 'admin',
        deletion_reason = $2,
        recovery_deadline_at = $3,
        updated_at = NOW()
      WHERE id = $4
      RETURNING *
    `,
      adminId || null,
      reason || 'Deleted by admin. Recoverable for 30 days.',
      deadline,
      id,
    );

    await this.execute(`
      INSERT INTO admin_notifications
        (type, title, message, data, created_by)
      VALUES ('business', 'Business Deleted', $1, $2, $3)
    `,
      `${business.name} was deleted by admin.`,
      {
        businessId: id,
        businessName: business.name,
        eventType: 'deleted',
        recoveryDeadlineAt: deadline,
      },
      adminId || null,
    );

    return business;
  }

  async restoreBusiness(id: string, adminId: string) {
    const existing = await this.first<any>(
      'SELECT * FROM businesses WHERE id = $1',
      id,
    );

    if (!existing.is_deleted) {
      throw new BadRequestException('Business is not deleted');
    }

    if (
      existing.recovery_deadline_at &&
      new Date(existing.recovery_deadline_at) < new Date()
    ) {
      throw new BadRequestException('Recovery window has expired');
    }

    const business = await this.first(`
      UPDATE businesses
      SET
        is_deleted = false,
        is_active = true,
        deleted_at = NULL,
        deleted_by_id = NULL,
        deleted_by_type = NULL,
        deletion_reason = NULL,
        recovery_deadline_at = NULL,
        updated_at = NOW()
      WHERE id = $1
      RETURNING *
    `, id);

    await this.execute(`
      INSERT INTO admin_notifications
        (type, title, message, data, created_by)
      VALUES ('business', 'Business Restored', $1, $2, $3)
    `,
      `${business.name} was restored by admin.`,
      {
        businessId: id,
        businessName: business.name,
        eventType: 'restored',
      },
      adminId || null,
    );

    return business;
  }

  // ─── User management ───────────────────────────────

  async getUser(id: string) {
    return this.first(`
      SELECT
        p.id, p.email, p.full_name, p.phone_number,
        p.current_business_id,
        NULL::UUID AS business_id,
        'profile' AS type,
        'profiles' AS table_source,
        false AS is_worker,
        p.is_active, p.created_at, p.updated_at,
        b.name AS business_name,
        b.subscription_tier,
        b.is_subscription_active,
        b.is_restricted AS business_restricted,
        b.restriction_reason AS business_restriction_reason
      FROM profiles p
      LEFT JOIN businesses b ON b.id = p.current_business_id
      WHERE p.id = $1

      UNION ALL

      SELECT
        w.id, w.email, w.full_name,
        w.phone AS phone_number,
        w.business_id AS current_business_id,
        w.business_id,
        'worker' AS type,
        'workers' AS table_source,
        true AS is_worker,
        w.is_active, w.created_at, w.updated_at,
        b.name AS business_name,
        b.subscription_tier,
        b.is_subscription_active,
        b.is_restricted AS business_restricted,
        b.restriction_reason AS business_restriction_reason
      FROM workers w
      LEFT JOIN businesses b ON b.id = w.business_id
      WHERE w.id = $1
    `, id);
  }

  async updateUser(id: string, body: any) {
    const allowed = {
      fullName: 'full_name',
      full_name: 'full_name',
      phoneNumber: 'phone_number',
      phone_number: 'phone_number',
      isActive: 'is_active',
    };

    const { sets, values } = this.pickColumns(body, allowed);

    if (!sets.length) {
      throw new BadRequestException(
        'No supported user fields supplied',
      );
    }

    values.push(id);

    return this.first(`
      UPDATE profiles
      SET ${sets.join(', ')}, updated_at = NOW()
      WHERE id = $${values.length}
      RETURNING *
    `, ...values);
  }

  async deleteUser(id: string, adminId: string, reason?: string) {
    const deadline = new Date(Date.now() + RECOVERY_WINDOW_MS);

    const profile = await this.query<any>(`
      UPDATE profiles
      SET
        is_deleted = true,
        is_active = false,
        deleted_at = NOW(),
        deleted_by_id = $1,
        deleted_by_type = 'admin',
        deletion_reason = $2,
        recovery_deadline_at = $3,
        updated_at = NOW()
      WHERE id = $4
      RETURNING id, full_name
    `,
      adminId || null,
      reason || 'Deleted by admin. Recoverable for 30 days.',
      deadline,
      id,
    );

    const worker = await this.query<any>(`
      UPDATE workers
      SET is_active = false, updated_at = NOW()
      WHERE id = $1
      RETURNING id, full_name
    `, id);

    if (!profile.length && !worker.length) {
      throw new NotFoundException('User not found');
    }

    const displayName =
      profile[0]?.full_name || worker[0]?.full_name || 'User';

    await this.execute(`
      INSERT INTO admin_notifications
        (type, title, message, data, created_by)
      VALUES ('user', 'User Deleted', $1, $2, $3)
    `,
      `${displayName} was deleted by admin.`,
      {
        userId: id,
        displayName,
        eventType: profile.length > 0 ? 'deleted' : 'deactivated',
        recoveryDeadlineAt: profile.length > 0 ? deadline : null,
      },
      adminId || null,
    );

    return {
      id,
      deleted: true,
      wasProfile: profile.length > 0,
      wasWorker: worker.length > 0,
    };
  }

  async restoreUser(id: string, adminId: string) {
    const existing = await this.query<any>(
      'SELECT * FROM profiles WHERE id = $1',
      id,
    );

    if (existing.length) {
      const profile = existing[0];

      if (!profile.is_deleted) {
        throw new BadRequestException('User is not deleted');
      }

      if (
        profile.recovery_deadline_at &&
        new Date(profile.recovery_deadline_at) < new Date()
      ) {
        throw new BadRequestException('Recovery window has expired');
      }

      const restored = await this.first(`
        UPDATE profiles
        SET
          is_deleted = false,
          is_active = true,
          deleted_at = NULL,
          deleted_by_id = NULL,
          deleted_by_type = NULL,
          deletion_reason = NULL,
          recovery_deadline_at = NULL,
          updated_at = NOW()
        WHERE id = $1
        RETURNING *
      `, id);

      await this.execute(`
        INSERT INTO admin_notifications
          (type, title, message, data, created_by)
        VALUES ('user', 'User Restored', $1, $2, $3)
      `,
        `${restored.full_name || 'User'} was restored by admin.`,
        { userId: id, eventType: 'restored' },
        adminId || null,
      );

      return restored;
    }

    return this.first(`
      UPDATE workers
      SET is_active = true, updated_at = NOW()
      WHERE id = $1
      RETURNING *
    `, id);
  }

  // ─── Settings ──────────────────────────────────────

  async getSettings() {
    const rows = await this.query<any>(`
      SELECT settings
      FROM admin_settings
      WHERE id = 'admin_settings'
      LIMIT 1
    `);

    return rows[0]?.settings || {};
  }

  async updateSettings(settings: any, adminId: string) {
    const rows = await this.query<any>(`
      INSERT INTO admin_settings
        (id, settings, updated_by, updated_at)
      VALUES ('admin_settings', $1, $2, NOW())
      ON CONFLICT (id)
      DO UPDATE SET
        settings = EXCLUDED.settings,
        updated_by = EXCLUDED.updated_by,
        updated_at = NOW()
      RETURNING settings
    `, settings, adminId || null);

    return rows[0]?.settings || {};
  }

  // ─── Worker subscription grants ────────────────────

  private subscriptionGrantJson() {
    const now = new Date();
    const expiry = new Date(
      now.getTime() + 365 * 24 * 60 * 60 * 1000,
    );

    return {
      hasActiveSubscription: true,
      subscriptionPlan: 'admin_yearly',
      subscriptionStartDate: now.toISOString(),
      subscriptionEndDate: expiry.toISOString(),
      subscriptionPaymentRequired: false,
      subscriptionSource: 'admin-grant',
      subscriptionActivatedBy: 'admin',
    };
  }

  async grantWorkerSubscription(id: string) {
    return this.first(`
      UPDATE workers
      SET
        permissions = COALESCE(permissions, '{}'::jsonb) || $1::jsonb,
        updated_at = NOW()
      WHERE id = $2
      RETURNING *
    `, this.subscriptionGrantJson(), id);
  }

  async grantBusinessWorkersSubscription(businessId: string) {
    const rows = await this.query<any>(`
      UPDATE workers
      SET
        permissions = COALESCE(permissions, '{}'::jsonb) || $1::jsonb,
        updated_at = NOW()
      WHERE business_id = $2
      RETURNING id
    `, this.subscriptionGrantJson(), businessId);

    return { updated: rows.length };
  }

  // ─── Subscription history ──────────────────────────

  async getBusinessSubscriptions(id: string) {
    const data = await this.query(`
      SELECT * FROM (
        SELECT
          id, plan_id, plan_name,
          NULL AS plan_tier,
          amount, status,
          created_at AS "createdAt",
          'request' AS source
        FROM subscription_requests
        WHERE business_id = $1

        UNION ALL

        SELECT
          id, plan_id,
          NULL AS plan_name,
          plan_tier,
          amount,
          action AS status,
          created_at AS "createdAt",
          'event' AS source
        FROM subscription_events
        WHERE business_id = $1
      ) combined
      ORDER BY "createdAt" DESC
      LIMIT 50
    `, id);

    return { data };
  }

  async getSubscriptionRequests() {
    const data = await this.query(`
      SELECT
        sr.*,
        p.full_name AS user_name,
        p.email AS user_email,
        b.name AS business_name,
        b.subscription_tier AS business_tier,
        b.business_class AS business_class
      FROM subscription_requests sr
      LEFT JOIN profiles p ON p.id = sr.user_id
      LEFT JOIN businesses b
        ON b.id = COALESCE(sr.business_id, p.current_business_id)
      ORDER BY sr.created_at DESC
      LIMIT 500
    `);

    return { data };
  }

  // ─── Payment transactions ──────────────────────────

  async getPayments(filters: any) {
    const conditions: string[] = [];
    const params: any[] = [];

    if (filters.startDate) {
      params.push(filters.startDate);
      conditions.push(`pt.created_at >= $${params.length}`);
    }

    if (filters.endDate) {
      params.push(filters.endDate);
      conditions.push(`pt.created_at <= $${params.length}`);
    }

    const data = await this.query(`
      SELECT
        pt.*,
        COALESCE(pt.business_name, b.name) AS business_name,
        COALESCE(pt.business_category, b.business_type) AS business_category,
        COALESCE(pt.business_tier, b.subscription_tier) AS business_tier
      FROM payment_transactions pt
      LEFT JOIN businesses b ON b.id = pt.business_id
      ${conditions.length ? `WHERE ${conditions.join(' AND ')}` : ''}
      ORDER BY pt.created_at DESC
    `, ...params);

    return { data };
  }

  async declinePaymentTransaction(id: string, reason?: string) {
    await this.first(`
      UPDATE payment_transactions
      SET status = 'declined', updated_at = NOW()
      WHERE id = $1
      RETURNING *
    `, id);

    return { success: true, reason: reason || null };
  }

  // ─── Email logs ────────────────────────────────────

  async getEmails() {
    const data = await this.query(`
      SELECT *
      FROM admin_email_logs
      ORDER BY created_at DESC
      LIMIT 200
    `);

    return { data };
  }

  async createEmail(dto: any, adminId: string) {
    const rows = await this.query(`
      INSERT INTO admin_email_logs
        (subject, body, recipients, sent_by)
      VALUES ($1, $2, $3::jsonb, $4)
      RETURNING *
    `,
      dto.subject,
      dto.body || '',
      JSON.stringify(dto.recipients),
      adminId || null,
    );

    return rows[0];
  }

  async updateEmail(id: string, dto: any) {
    return this.first(`
      UPDATE admin_email_logs
      SET
        status = COALESCE($1, status),
        sent_count = COALESCE($2, sent_count),
        failed_count = COALESCE($3, failed_count),
        failed_recipients = COALESCE($4::jsonb, failed_recipients),
        completed_at = NOW()
      WHERE id = $5
      RETURNING *
    `,
      dto.status || null,
      dto.sentCount ?? null,
      dto.failedCount ?? null,
      dto.failedRecipients
        ? JSON.stringify(dto.failedRecipients)
        : null,
      id,
    );
  }

  // ─── Internal workers ──────────────────────────────

  async getInternalWorkers() {
    const rows = await this.query(`
      SELECT *
      FROM managecare_workers
      ORDER BY created_at DESC
    `);

    return { data: rows.map(row => this.omitPasswordHash(row)) };
  }

  async getMyInternalWorker(id: string) {
    const worker = await this.first(`
      SELECT *
      FROM managecare_workers
      WHERE id = $1 AND is_active = true
    `, id);

    return this.omitPasswordHash(worker);
  }

  async changeMyInternalWorkerPassword(
    id: string,
    dto: any,
  ) {
    const rows = await this.query<any>(`
      SELECT password_hash
      FROM managecare_workers
      WHERE id = $1 AND is_active = true
    `, id);

    if (!rows.length) {
      throw new NotFoundException('Worker record not found');
    }

    if (
      !rows[0].password_hash ||
      !(await bcrypt.compare(
        dto.currentPassword,
        rows[0].password_hash,
      ))
    ) {
      throw new UnauthorizedException(
        'Current password is incorrect',
      );
    }

    const newHash = await bcrypt.hash(dto.newPassword, 10);

    await this.execute(`
      UPDATE managecare_workers
      SET password_hash = $1, updated_at = NOW()
      WHERE id = $2
    `, newHash, id);

    return { success: true };
  }

  async createInternalWorker(dto: any, adminId: string) {
    const passwordHash = dto.password
      ? await bcrypt.hash(dto.password, 10)
      : null;

    const worker = await this.first(`
      INSERT INTO managecare_workers
        (
          name, email, phone, role, role_key,
          is_active, password_hash, created_by, updated_by
        )
      VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $8)
      RETURNING *
    `,
      dto.name,
      dto.email || null,
      dto.phone || null,
      dto.role,
      dto.roleKey || null,
      dto.isActive !== false,
      passwordHash,
      adminId || null,
    );

    return this.omitPasswordHash(worker);
  }

  async updateInternalWorker(
    id: string,
    dto: any,
    adminId: string,
  ) {
    const allowed = {
      name: 'name',
      email: 'email',
      phone: 'phone',
      role: 'role',
      roleKey: 'role_key',
      isActive: 'is_active',
    };

    const { sets, values } = this.pickColumns(dto, allowed);

    if (dto.password) {
      values.push(await bcrypt.hash(dto.password, 10));
      sets.push(`password_hash = $${values.length}`);
    }

    if (!sets.length) {
      throw new BadRequestException(
        'No supported worker fields supplied',
      );
    }

    values.push(adminId || null);
    values.push(id);

    const worker = await this.first(`
      UPDATE managecare_workers
      SET
        ${sets.join(', ')},
        updated_by = $${values.length - 1},
        updated_at = NOW()
      WHERE id = $${values.length}
      RETURNING *
    `, ...values);

    return this.omitPasswordHash(worker);
  }

  // ─── Company expenses ──────────────────────────────

  async getCompanyExpenses(filters: any) {
    const conditions: string[] = [];
    const params: any[] = [];

    if (filters.startDate) {
      params.push(filters.startDate);
      conditions.push(`expense_date >= $${params.length}`);
    }

    if (filters.endDate) {
      params.push(filters.endDate);
      conditions.push(`expense_date <= $${params.length}`);
    }

    const data = await this.query(`
      SELECT *
      FROM company_expenses
      ${conditions.length ? `WHERE ${conditions.join(' AND ')}` : ''}
      ORDER BY expense_date DESC, created_at DESC
    `, ...params);

    return { data };
  }

  async createCompanyExpense(dto: any, adminId: string) {
    const rows = await this.query(`
      INSERT INTO company_expenses
        (
          title, amount, category, description,
          expense_date, receipt_url, created_by
        )
      VALUES (
        $1, $2, $3, $4,
        COALESCE($5::TIMESTAMPTZ, NOW()), $6, $7
      )
      RETURNING *
    `,
      dto.title,
      dto.amount,
      dto.category || null,
      dto.description || null,
      dto.expenseDate || null,
      dto.receiptUrl || null,
      adminId || null,
    );

    return rows[0];
  }

  // ─── Work items ────────────────────────────────────

  private workItemOrder = `
    CASE priority
      WHEN 'urgent' THEN 0
      WHEN 'high' THEN 1
      WHEN 'normal' THEN 2
      ELSE 3
    END,
    COALESCE(due_date, NOW()) ASC,
    created_at DESC
  `;

  async getWorkItems() {
    const data = await this.query(`
      SELECT *
      FROM admin_work_items
      ORDER BY ${this.workItemOrder}
    `);

    return { data };
  }

  async getMyWorkItems(workerId: string) {
    const data = await this.query(`
      SELECT
        id, title, description, assigned_to,
        assigned_to_worker_id, type, priority,
        status, due_date, created_by, updated_by,
        created_at, updated_at
      FROM admin_work_items
      WHERE assigned_to_worker_id = $1
      ORDER BY ${this.workItemOrder}
    `, workerId);

    return { data };
  }

  async createWorkItem(dto: any, adminId: string) {
    const parsedCost = this.parseToolingCost(dto.toolingCost);

    if (
      dto.toolingCost != null &&
      parsedCost === undefined
    ) {
      throw new BadRequestException(
        'toolingCost must be a non-negative number',
      );
    }

    let assignedTo = dto.assignedTo || null;

    if (dto.assignedToWorkerId && !assignedTo) {
      const worker = await this.query<any>(`
        SELECT name
        FROM managecare_workers
        WHERE id = $1
      `, dto.assignedToWorkerId);

      assignedTo = worker[0]?.name || null;
    }

    const rows = await this.query(`
      INSERT INTO admin_work_items
        (
          title, description, assigned_to,
          assigned_to_worker_id, type, priority,
          status, due_date, tooling_cost,
          created_by, updated_by
        )
      VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $10)
      RETURNING *
    `,
      dto.title,
      dto.description,
      assignedTo,
      dto.assignedToWorkerId || null,
      dto.type || 'fix',
      dto.priority || 'normal',
      dto.status || 'pending',
      dto.dueDate || null,
      parsedCost,
      adminId || null,
    );

    return rows[0];
  }

  async updateWorkerWorkItemStatus(
    id: string,
    workerId: string,
    status: string,
  ) {
    if (status !== 'review') {
      throw new BadRequestException(
        'Workers may only submit a job for review',
      );
    }

    return this.first(`
      UPDATE admin_work_items
      SET
        status = 'review',
        updated_by = $1,
        updated_at = NOW()
      WHERE
        id = $2
        AND assigned_to_worker_id = $1
        AND status = 'pending'
      RETURNING *
    `, workerId, id);
  }

  async updateWorkItem(
    id: string,
    dto: any,
    adminId: string,
  ) {
    const body = { ...dto };

    if (
      Object.prototype.hasOwnProperty.call(body, 'toolingCost')
    ) {
      const parsedCost = this.parseToolingCost(body.toolingCost);

      if (
        body.toolingCost != null &&
        parsedCost === undefined
      ) {
        throw new BadRequestException(
          'toolingCost must be a non-negative number',
        );
      }

      body.toolingCost = parsedCost;
    }

    const allowed = {
      title: 'title',
      description: 'description',
      assignedTo: 'assigned_to',
      assignedToWorkerId: 'assigned_to_worker_id',
      type: 'type',
      priority: 'priority',
      status: 'status',
      dueDate: 'due_date',
      toolingCost: 'tooling_cost',
    };

    const { sets, values } = this.pickColumns(body, allowed);

    if (!sets.length) {
      throw new BadRequestException(
        'No supported work item fields supplied',
      );
    }

    values.push(adminId || null);
    values.push(id);

    return this.first(`
      UPDATE admin_work_items
      SET
        ${sets.join(', ')},
        updated_by = $${values.length - 1},
        updated_at = NOW()
      WHERE id = $${values.length}
      RETURNING *
    `, ...values);
  }

    // ─── Admin subscription grant ──────────────────────

  async grantBusinessSubscription(
    businessId: string,
    dto: any,
    adminId: string,
    io?: any,
  ) {
    if (!dto.tier || !dto.durationDays) {
      throw new BadRequestException(
        'tier and durationDays are required',
      );
    }

    const tier = dto.tier.toLowerCase();
    const planId = `${tier}_${dto.durationDays}d`;

    const result = await this.prisma.$transaction(async tx => {
      const now = new Date();
      const endDate = new Date(
        now.getTime() +
        dto.durationDays * 24 * 60 * 60 * 1000,
      );

      const businesses = await tx.$queryRawUnsafe<any[]>(`
        UPDATE businesses SET
          subscription_tier = $1,
          subscription_plan = $2,
          business_class = $1,
          subscription_start_date = $3,
          subscription_end_date = $4,
          is_subscription_active = true,
          subscription_status = 'approved',
          subscription_review_status = 'approved',
          subscription_synced_at = NOW(),
          updated_at = NOW()
        WHERE id = $5
        RETURNING *
      `, tier, planId, now, endDate, businessId);

      if (!businesses.length) {
        throw new NotFoundException('Business not found');
      }

      const business = businesses[0];

      const pending = await tx.$queryRawUnsafe<any[]>(`
        UPDATE subscription_requests
        SET status = 'approved', updated_at = NOW()
        WHERE business_id = $1 AND status = 'pending'
        RETURNING id
      `, businessId);

      await tx.$executeRawUnsafe(`
        INSERT INTO subscription_events
          (business_id, action, plan_id, plan_tier, start_date, end_date)
        VALUES ($1, 'admin_granted', $2, $3, $4, $5)
      `, businessId, planId, tier, now, endDate);

      const recipients = await tx.$queryRawUnsafe<any[]>(`
        SELECT id FROM profiles
        WHERE current_business_id = $1

        UNION

        SELECT id FROM workers
        WHERE business_id = $1 AND is_active = true
      `, businessId);

      return {
        business,
        approvedPendingCount: pending.length,
        recipients,
        endDate,
        resolvedName: dto.businessName || business.name,
      };
    });

    // Notify only after the transaction has committed.
    const endLabel =
      `${result.endDate.getDate()}/` +
      `${result.endDate.getMonth() + 1}/` +
      `${result.endDate.getFullYear()}`;

    for (const recipient of result.recipients) {
      try {
        const rows = await this.query<any>(`
          INSERT INTO notifications
            (user_id, business_id, title, body, type)
          VALUES ($1, $2, $3, $4, 'subscription')
          RETURNING *
        `,
          recipient.id,
          businessId,
          'Subscription Activated',
          `${result.resolvedName} now has a ${tier.toUpperCase()} subscription active until ${endLabel}.`,
        );

        io?.to(`user:${recipient.id}`)
          .emit('notification', rows[0]);
      } catch (error: any) {
        console.error(
          `[Admin] Subscription notification skipped for ${recipient.id}`,
          error?.message ?? String(error),
        );
      }
    }

    return {
      business: result.business,
      approvedPendingCount: result.approvedPendingCount,
    };
  }

  async declineBusinessSubscription(
    businessId: string,
    reason?: string,
  ) {
    const declineReason =
      reason?.trim() || 'Declined by admin review.';

    return this.prisma.$transaction(async tx => {
      const businesses = await tx.$queryRawUnsafe<any[]>(`
        UPDATE businesses SET
          is_subscription_active = false,
          subscription_status = 'declined',
          subscription_review_status = 'declined',
          updated_at = NOW()
        WHERE id = $1
        RETURNING *
      `, businessId);

      if (!businesses.length) {
        throw new NotFoundException('Business not found');
      }

      const pending = await tx.$queryRawUnsafe<any[]>(`
        UPDATE subscription_requests
        SET
          status = 'rejected',
          notes = $2,
          updated_at = NOW()
        WHERE business_id = $1 AND status = 'pending'
        RETURNING id
      `, businessId, declineReason);

      await tx.$executeRawUnsafe(`
        INSERT INTO subscription_events (business_id, action)
        VALUES ($1, 'admin_declined')
      `, businessId);

      return {
        business: businesses[0],
        declinedPendingCount: pending.length,
      };
    });
  }

  // ─── Subscription request approval ─────────────────

  async approveSubscriptionRequest(id: string, durationDays: number) {
    if (!durationDays) {
      throw new BadRequestException('durationDays is required');
    }

    return this.prisma.$transaction(async tx => {
      const requests = await tx.$queryRawUnsafe<any[]>(`
        SELECT *
        FROM subscription_requests
        WHERE id = $1
      `, id);

      if (!requests.length) {
        throw new NotFoundException(
          'Subscription request not found',
        );
      }

      const request = requests[0];

      let businessId = request.business_id;

      if (!businessId && request.user_id) {
        const profiles = await tx.$queryRawUnsafe<any[]>(`
          SELECT current_business_id
          FROM profiles
          WHERE id = $1
        `, request.user_id);

        businessId = profiles[0]?.current_business_id || null;
      }

      const now = new Date();
      const endDate = new Date(
        now.getTime() + durationDays * 86400000,
      );

      const planTier = request.plan_id
        ? request.plan_id.split('_')[0]
        : null;

      if (businessId) {
        await tx.$executeRawUnsafe(`
          UPDATE businesses SET
            subscription_tier = COALESCE($1, subscription_tier),
            subscription_plan = $2,
            subscription_start_date = $3,
            subscription_end_date = $4,
            is_subscription_active = true,
            subscription_status = 'approved',
            subscription_review_status = 'approved',
            subscription_synced_at = NOW(),
            updated_at = NOW()
          WHERE id = $5
        `,
          planTier,
          request.plan_id,
          now,
          endDate,
          businessId,
        );
      }

      if (request.user_id) {
        await tx.$executeRawUnsafe(`
          UPDATE profiles SET
            subscription_business_id =
              COALESCE($1, subscription_business_id),
            subscription_plan = $2,
            subscription_tier = COALESCE($3, subscription_tier),
            has_active_subscription = true,
            subscription_status = 'approved',
            subscription_start_date = $4,
            subscription_end_date = $5,
            subscription_payment_required = false,
            subscription_amount = $6,
            subscription_activated_at = NOW(),
            updated_at = NOW()
          WHERE id = $7
        `,
          businessId,
          request.plan_id,
          planTier,
          now,
          endDate,
          request.amount,
          request.user_id,
        );
      }

      await tx.$executeRawUnsafe(`
        UPDATE subscription_requests
        SET status = 'approved', updated_at = NOW()
        WHERE id = $1
      `, id);

      if (request.transaction_id) {
        await tx.$executeRawUnsafe(`
          UPDATE payment_transactions
          SET status = 'processed', updated_at = NOW()
          WHERE transaction_id = $1
        `, request.transaction_id);
      }

      await tx.$executeRawUnsafe(`
        INSERT INTO subscription_events
          (
            user_id, business_id, action, plan_id,
            plan_tier, amount, start_date, end_date
          )
        VALUES ($1, $2, 'admin_approved', $3, $4, $5, $6, $7)
      `,
        request.user_id,
        businessId,
        request.plan_id,
        planTier,
        request.amount,
        now,
        endDate,
      );

      return {
        success: true,
        businessId,
        userId: request.user_id,
        startDate: now,
        endDate,
      };
    });
  }

  async declineSubscriptionRequest(id: string, reason?: string) {
    const declineReason =
      reason?.trim() || 'Declined by admin review.';

    return this.prisma.$transaction(async tx => {
      const requests = await tx.$queryRawUnsafe<any[]>(`
        SELECT *
        FROM subscription_requests
        WHERE id = $1
      `, id);

      if (!requests.length) {
        throw new NotFoundException(
          'Subscription request not found',
        );
      }

      const request = requests[0];
      let businessId = request.business_id;

      if (!businessId && request.user_id) {
        const profiles = await tx.$queryRawUnsafe<any[]>(`
          SELECT current_business_id
          FROM profiles
          WHERE id = $1
        `, request.user_id);

        businessId = profiles[0]?.current_business_id || null;
      }

      await tx.$executeRawUnsafe(`
        UPDATE subscription_requests
        SET status = 'rejected', notes = $2, updated_at = NOW()
        WHERE id = $1
      `, id, declineReason);

      if (businessId) {
        await tx.$executeRawUnsafe(`
          UPDATE businesses SET
            is_subscription_active = false,
            subscription_status = 'declined',
            subscription_review_status = 'declined',
            updated_at = NOW()
          WHERE id = $1
        `, businessId);
      }

      if (request.user_id) {
        await tx.$executeRawUnsafe(`
          UPDATE profiles SET
            has_active_subscription = false,
            subscription_status = 'declined',
            subscription_payment_required = true,
            updated_at = NOW()
          WHERE id = $1
        `, request.user_id);
      }

      if (request.transaction_id) {
        await tx.$executeRawUnsafe(`
          UPDATE payment_transactions
          SET status = 'declined', updated_at = NOW()
          WHERE transaction_id = $1
        `, request.transaction_id);
      }

      await tx.$executeRawUnsafe(`
        INSERT INTO subscription_events
          (user_id, business_id, action, plan_id)
        VALUES ($1, $2, 'admin_declined', $3)
      `,
        request.user_id,
        businessId,
        request.plan_id,
      );

      return { success: true };
    });
  }

  // ─── Direct payment transaction approval ───────────

  async approvePaymentTransaction(
    id: string,
    dto: any,
  ) {
    if (!dto.planId || !dto.durationDays) {
      throw new BadRequestException(
        'planId and durationDays are required',
      );
    }

    return this.prisma.$transaction(async tx => {
      const transactions = await tx.$queryRawUnsafe<any[]>(`
        SELECT *
        FROM payment_transactions
        WHERE id = $1
      `, id);

      if (!transactions.length) {
        throw new NotFoundException('Transaction not found');
      }

      const transaction = transactions[0];

      let businessId = transaction.business_id;
      let userId = null;

      if (transaction.email) {
        const profiles = await tx.$queryRawUnsafe<any[]>(`
          SELECT id, current_business_id
          FROM profiles
          WHERE lower(email) = lower($1)
        `, transaction.email);

        if (profiles.length) {
          userId = profiles[0].id;
          businessId =
            businessId || profiles[0].current_business_id;
        }
      }

      const now = new Date();
      const endDate = new Date(
        now.getTime() + dto.durationDays * 86400000,
      );

      if (businessId) {
        await tx.$executeRawUnsafe(`
          UPDATE businesses SET
            subscription_tier = COALESCE($1, subscription_tier),
            subscription_plan = $2,
            subscription_start_date = $3,
            subscription_end_date = $4,
            is_subscription_active = true,
            subscription_status = 'approved',
            subscription_review_status = 'approved',
            subscription_synced_at = NOW(),
            updated_at = NOW()
          WHERE id = $5
        `,
          dto.planTier || null,
          dto.planId,
          now,
          endDate,
          businessId,
        );
      }

      if (userId) {
        await tx.$executeRawUnsafe(`
          UPDATE profiles SET
            subscription_business_id =
              COALESCE($1, subscription_business_id),
            subscription_plan = $2,
            subscription_tier = COALESCE($3, subscription_tier),
            has_active_subscription = true,
            subscription_status = 'approved',
            subscription_start_date = $4,
            subscription_end_date = $5,
            subscription_payment_required = false,
            subscription_amount = $6,
            subscription_activated_at = NOW(),
            updated_at = NOW()
          WHERE id = $7
        `,
          businessId,
          dto.planId,
          dto.planTier || null,
          now,
          endDate,
          transaction.amount,
          userId,
        );
      }

      await tx.$executeRawUnsafe(`
        UPDATE payment_transactions
        SET status = 'processed', updated_at = NOW()
        WHERE id = $1
      `, id);

      await tx.$executeRawUnsafe(`
        UPDATE subscription_requests
        SET status = 'approved', updated_at = NOW()
        WHERE transaction_id = $1 AND status = 'pending'
      `, transaction.transaction_id);

      await tx.$executeRawUnsafe(`
        INSERT INTO subscription_events
          (
            user_id, business_id, action, plan_id,
            plan_tier, amount, start_date, end_date
          )
        VALUES ($1, $2, 'admin_approved', $3, $4, $5, $6, $7)
      `,
        userId,
        businessId,
        dto.planId,
        dto.planTier || null,
        transaction.amount,
        now,
        endDate,
      );

      return {
        success: true,
        businessId,
        userId,
        startDate: now,
        endDate,
      };
    });
  }

  // ─── Notification broadcast ────────────────────────

  async broadcastNotification(dto: any, io?: any) {
    if (!dto.title || !dto.body) {
      throw new BadRequestException('title and body are required');
    }

    const targets = Array.isArray(dto.userIds)
      ? dto.userIds.filter(Boolean)
      : [];

    if (!targets.length) {
      throw new BadRequestException(
        'userIds must be a non-empty array',
      );
    }

    const sent: string[] = [];

    for (const userId of targets) {
      try {
        const rows = await this.query<any>(`
          INSERT INTO notifications (user_id, title, body, type)
          VALUES ($1, $2, $3, $4)
          RETURNING *
        `,
          userId,
          dto.title,
          dto.body,
          dto.type || 'general',
        );

        sent.push(rows[0].id);

        io?.to(`user:${userId}`)
          .emit('notification', rows[0]);
      } catch (error: any) {
        console.error(
          `[Admin] Broadcast notification skipped for ${userId}:`,
          error?.message ?? String(error),
        );
      }
    }

    return {
      message: 'Notifications sent',
      count: sent.length,
      attempted: targets.length,
    };
  }
    async getDailySales(businessId: string, date?: string) {
    const dateKey = date
      ? String(date).slice(0, 10)
      : new Intl.DateTimeFormat('en-CA', {
          timeZone: 'Africa/Lagos',
        }).format(new Date());

    const parsedDate = new Date(`${dateKey}T00:00:00Z`);

    if (
      !/^\d{4}-\d{2}-\d{2}$/.test(dateKey) ||
      Number.isNaN(parsedDate.getTime()) ||
      parsedDate.toISOString().slice(0, 10) !== dateKey
    ) {
      throw new BadRequestException('Invalid date');
    }

    const business = await this.query<any>(`
      SELECT owner_id
      FROM businesses
      WHERE id = $1 AND is_active = true
    `, businessId);

    const ownerId = business[0]?.owner_id;

    if (!ownerId) {
      throw new NotFoundException('Business not found');
    }

    const [
      sales,
      saleItems,
      pumps,
      pumpUploads,
      petroleumInventory,
      previousDay,
    ] = await Promise.all([
      this.query<any>(`
        SELECT
          id, worker_name, payment_method,
          final_amount, created_at, sale_type
        FROM sales
        WHERE business_id = $1
          AND created_at >= (
            $2::date::timestamp AT TIME ZONE 'Africa/Lagos'
          )
          AND created_at < (
            ($2::date + 1)::timestamp AT TIME ZONE 'Africa/Lagos'
          )
        ORDER BY created_at DESC
      `, businessId, dateKey),

      this.query<any>(`
        SELECT
          si.sale_id,
          si.product_name,
          si.quantity,
          si.total,
          COALESCE(i.cost_price, 0) AS cost_price
        FROM sale_items si
        JOIN sales s ON s.id = si.sale_id
        LEFT JOIN inventory i ON i.id = si.product_id
        WHERE s.business_id = $1
          AND s.created_at >= (
            $2::date::timestamp AT TIME ZONE 'Africa/Lagos'
          )
          AND s.created_at < (
            ($2::date + 1)::timestamp AT TIME ZONE 'Africa/Lagos'
          )
      `, businessId, dateKey),

      this.query<any>(`
        SELECT
          p.id, p.pump_number, p.product_id,
          i.name AS product_name
        FROM pumps p
        LEFT JOIN inventory i
          ON i.id = p.product_id
          AND i.business_id = p.business_id
        WHERE p.business_id = $1 AND p.is_active = true
        ORDER BY p.pump_number
      `, businessId),

      this.query<any>(`
        SELECT
          pump_id, pump_number, product_id,
          product_name, worker_id, worker_name,
          sold_volume, expected_amount, status, uploaded_at
        FROM pump_daily_uploads
        WHERE business_id = $1
          AND uploaded_at >= (
            $2::date::timestamp AT TIME ZONE 'Africa/Lagos'
          )
          AND uploaded_at < (
            ($2::date + 1)::timestamp AT TIME ZONE 'Africa/Lagos'
          )
        ORDER BY uploaded_at DESC
        LIMIT 500
      `, businessId, dateKey),

      this.query<any>(`
        SELECT
          i.id, i.name, i.category, i.unit, i.quantity
        FROM inventory i
        WHERE i.business_id = $1
          AND COALESCE(i.is_active, true) = true
          AND (
            LOWER(COALESCE(i.category, ''))
              ~ '(fuel|petrol|diesel|kerosene|petroleum|gas)'
            OR LOWER(COALESCE(i.name, ''))
              ~ '(fuel|petrol|diesel|kerosene|petroleum|pms|ago|dpk|gas)'
            OR i.id IN (
              SELECT p.product_id
              FROM pumps p
              WHERE p.business_id = $1
                AND p.product_id IS NOT NULL
            )
          )
        ORDER BY i.name
      `, businessId),

      this.query<any>(`
        SELECT COALESCE(SUM(final_amount), 0)::DECIMAL(12,2) AS total
        FROM sales
        WHERE business_id = $1
          AND created_at >= (
            ($2::date - 1)::timestamp AT TIME ZONE 'Africa/Lagos'
          )
          AND created_at < (
            $2::date::timestamp AT TIME ZONE 'Africa/Lagos'
          )
      `, businessId, dateKey),
    ]);

    const cashierTotals: Record<string, number> = {};
    const paymentMethodTotals: Record<string, number> = {};
    const itemsBySaleId: Record<string, any[]> = {};

    let totalSales = 0;

    for (const row of saleItems) {
      if (!itemsBySaleId[row.sale_id]) {
        itemsBySaleId[row.sale_id] = [];
      }

      itemsBySaleId[row.sale_id].push({
        productName: row.product_name || 'Unknown',
        quantity: Number(row.quantity) || 0,
        total: Number(row.total) || 0,
      });
    }

    const transactions = sales.map(row => {
      const amount = Number(row.final_amount) || 0;
      const cashier = row.worker_name || 'Unknown';
      const method = row.payment_method || 'Unknown';

      totalSales += amount;

      cashierTotals[cashier] =
        (cashierTotals[cashier] || 0) + amount;

      paymentMethodTotals[method] =
        (paymentMethodTotals[method] || 0) + amount;

      return {
        id: row.id,
        cashier,
        total: amount,
        paymentMethod: method,
        createdAt: row.created_at,
        saleType: row.sale_type || 'retail',
        items: itemsBySaleId[row.id] || [],
      };
    });

    const items: Record<string, { quantity: number; sales: number }> = {};
    let totalCost = 0;

    for (const row of saleItems) {
      const quantity = Number(row.quantity) || 0;
      const lineTotal = Number(row.total) || 0;

      totalCost += (Number(row.cost_price) || 0) * quantity;

      const name = row.product_name || 'Unknown';

      if (!items[name]) {
        items[name] = { quantity: 0, sales: 0 };
      }

      items[name].quantity += quantity;
      items[name].sales += lineTotal;
    }

    const grossProfit = totalSales - totalCost;

    return {
      totalSales,
      totalCost,
      grossProfit,
      grossMarginPercent:
        totalSales > 0
          ? (grossProfit / totalSales) * 100
          : 0,
      transactionCount: transactions.length,
      items,
      cashierTotals,
      paymentMethodTotals,
      transactions,
      pumps,
      pumpUploads,
      petroleumInventory,
      previousDayTotal: Number(previousDay[0]?.total) || 0,
    };
  }
  
}