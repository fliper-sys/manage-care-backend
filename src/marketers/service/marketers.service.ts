import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
  UnauthorizedException,
} from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { createHash } from 'crypto';
import { compare, hash } from 'bcryptjs';
import { Prisma } from '@prisma/client';
import { PrismaService } from '@app/common';
import {
  AdjustBalanceDto,
  CreateMarketerDto,
  CreditRewardDto,
  RegisterReferredBusinessDto,
  RegisterReferredUserDto,
  RewardConfigDto,
  UpdateMarketerDto,
} from '../dto/marketers.dto';

type Row = Record<string, any>;

const num = (v: unknown): number => (v === null || v === undefined ? 0 : Number(v));
const iso = (v: unknown): string | null =>
  v instanceof Date ? v.toISOString() : v ? String(v) : null;
const norm = (v: unknown): string => String(v ?? '').trim().toLowerCase();

@Injectable()
export class MarketersService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly jwt: JwtService,
  ) {}

  // ---------------------------------------------------------------- shaping

  private marketer(row: Row, referredUserIds: string[] = []) {
    return {
      id: row.id,
      email: row.email ?? '',
      fullName: row.name ?? '',
      phoneNumber: row.phone ?? null,
      balance: num(row.balance),
      referredUserIds,
      isActive: row.is_active !== false,
      createdAt: iso(row.created_at),
      updatedAt: iso(row.updated_at),
      lastLoginAt: iso(row.last_login_at),
      profilePhotoUrl: row.profile_photo_url ?? null,
      totalCommissionEarned: num(row.total_commission_earned),
      totalReferralsApproved: num(row.total_referrals_approved),
      totalReferralsPending: num(row.total_referrals_pending),
      commissionRateOverride:
        row.commission_rate_override === null ||
        row.commission_rate_override === undefined
          ? null
          : num(row.commission_rate_override),
    };
  }

  private referral(row: Row) {
    return {
      id: row.id,
      marketerEmail: row.marketer_email ?? '',
      userId: row.user_id ?? '',
      userEmail: row.user_email ?? '',
      businessId: row.business_id ?? null,
      commissionAmount: num(row.commission_amount),
      status: row.status ?? 'pending',
      createdAt: iso(row.created_at),
      approvedAt: iso(row.approved_at),
      approvingAdminId: row.approving_admin_id ?? null,
      notes: row.notes ?? null,
    };
  }

  private reward(row: Row) {
    return {
      id: row.id,
      marketerId: row.marketer_id ?? '',
      marketerEmail: row.marketer_email ?? '',
      userId: row.user_id ?? '',
      userEmail: row.user_email ?? '',
      businessId: row.business_id ?? null,
      businessName: row.business_name ?? null,
      planId: row.plan_id ?? '',
      amount: num(row.amount),
      rewardType: row.reward_type ?? 'commission',
      periodKey: row.period_key ?? '',
      awardedAt: iso(row.awarded_at),
      createdAt: iso(row.created_at),
      sourceRequestId: row.source_request_id ?? null,
      sourceTransactionId: row.source_transaction_id ?? null,
      approvedBy: row.approved_by ?? null,
      status: row.status ?? 'awarded',
      isFirstActivation: row.is_first_activation === true,
    };
  }

  private async referredIds(emails: string[]): Promise<Map<string, string[]>> {
    const map = new Map<string, string[]>();
    if (!emails.length) return map;
    const rows = await this.prisma.$queryRaw<Row[]>`
      SELECT lower(marketer_email) AS email, user_id::text AS user_id
      FROM marketer_referrals
      WHERE user_id IS NOT NULL AND lower(marketer_email) IN (${Prisma.join(emails)})`;
    for (const r of rows) {
      const list = map.get(r.email) ?? [];
      if (!list.includes(r.user_id)) list.push(r.user_id);
      map.set(r.email, list);
    }
    return map;
  }

  // ------------------------------------------------------------------ auth

  private async verifyPassword(plain: string, stored: string | null) {
    if (!stored) return { ok: false, upgrade: false };
    if (/^[a-f0-9]{64}$/i.test(stored)) {
      // Legacy SHA-256 hash carried over from Firestore: accept once, then upgrade.
      const ok = createHash('sha256').update(plain).digest('hex') === stored;
      return { ok, upgrade: ok };
    }
    return { ok: await compare(plain, stored), upgrade: false };
  }

  async login(emailRaw: string, password: string) {
    const email = norm(emailRaw);
    const rows = await this.prisma.$queryRaw<Row[]>`
      SELECT * FROM app_marketers WHERE lower(email) = ${email} LIMIT 1`;
    const row = rows[0];
    const check = row
      ? await this.verifyPassword(password, row.password_hash)
      : { ok: false, upgrade: false };
    if (!row || !check.ok) {
      throw new UnauthorizedException('Invalid email or password');
    }
    if (row.is_active === false) {
      throw new UnauthorizedException('This marketer account is deactivated');
    }
    if (check.upgrade) {
      const upgraded = await hash(password, 10);
      await this.prisma.$executeRaw`
        UPDATE app_marketers SET password_hash = ${upgraded} WHERE id = ${row.id}::uuid`;
    }
    await this.prisma.$executeRaw`
      UPDATE app_marketers SET last_login_at = now() WHERE id = ${row.id}::uuid`;
    const token = await this.jwt.signAsync(
      { id: row.id, email: row.email, role: 'marketer' },
      { expiresIn: '12h' },
    );
    return { accessToken: token, marketer: await this.get(row.id) };
  }

  async get(id: string) {
    const rows = await this.prisma.$queryRaw<Row[]>`
      SELECT * FROM app_marketers WHERE id = ${id}::uuid`;
    if (!rows[0]) throw new NotFoundException('Marketer not found');
    const ids = await this.referredIds([norm(rows[0].email)]);
    return this.marketer(rows[0], ids.get(norm(rows[0].email)) ?? []);
  }

  async changePassword(id: string, current: string, next: string) {
    const rows = await this.prisma.$queryRaw<Row[]>`
      SELECT password_hash FROM app_marketers WHERE id = ${id}::uuid`;
    if (!rows[0]) throw new NotFoundException('Marketer not found');
    const check = await this.verifyPassword(current, rows[0].password_hash);
    if (!check.ok) throw new BadRequestException('Current password is incorrect');
    await this.setPassword(id, next);
    return { success: true };
  }

  async setPassword(id: string, next: string) {
    const hashed = await hash(next, 10);
    const n = await this.prisma.$executeRaw`
      UPDATE app_marketers SET password_hash = ${hashed}, updated_at = now()
      WHERE id = ${id}::uuid`;
    if (!n) throw new NotFoundException('Marketer not found');
    return { success: true };
  }

  // ----------------------------------------------------------- admin: CRUD

  async list() {
    const rows = await this.prisma.$queryRaw<Row[]>`
      SELECT * FROM app_marketers ORDER BY created_at DESC`;
    const ids = await this.referredIds(rows.map((r) => norm(r.email)).filter(Boolean));
    return rows.map((r) => this.marketer(r, ids.get(norm(r.email)) ?? []));
  }

  async create(dto: CreateMarketerDto) {
    const email = norm(dto.email);
    const existing = await this.prisma.$queryRaw<Row[]>`
      SELECT id FROM app_marketers WHERE lower(email) = ${email}`;
    if (existing.length) {
      throw new ConflictException('A marketer with this email already exists');
    }
    const hashed = await hash(dto.password, 10);
    const rows = await this.prisma.$queryRaw<Row[]>`
      INSERT INTO app_marketers (name, email, phone, password_hash, commission_rate_override)
      VALUES (${dto.fullName.trim()}, ${email}, ${dto.phoneNumber?.trim() || null},
              ${hashed}, ${dto.commissionRateOverride ?? null})
      RETURNING *`;
    return this.marketer(rows[0]);
  }

  async update(id: string, dto: UpdateMarketerDto) {
    const current = await this.prisma.$queryRaw<Row[]>`
      SELECT * FROM app_marketers WHERE id = ${id}::uuid`;
    if (!current[0]) throw new NotFoundException('Marketer not found');
    const c = current[0];
    const name = dto.fullName !== undefined ? dto.fullName.trim() : c.name;
    const phone = dto.phoneNumber !== undefined ? dto.phoneNumber.trim() || null : c.phone;
    const active = dto.isActive !== undefined ? dto.isActive : c.is_active;
    const rate =
      dto.commissionRateOverride === undefined
        ? c.commission_rate_override
        : dto.commissionRateOverride;
    const rows = await this.prisma.$queryRaw<Row[]>`
      UPDATE app_marketers
      SET name = ${name}, phone = ${phone}, is_active = ${active},
          commission_rate_override = ${rate}, updated_at = now()
      WHERE id = ${id}::uuid RETURNING *`;
    const ids = await this.referredIds([norm(rows[0].email)]);
    return this.marketer(rows[0], ids.get(norm(rows[0].email)) ?? []);
  }

  async remove(id: string) {
    const n = await this.prisma.$executeRaw`
      DELETE FROM app_marketers WHERE id = ${id}::uuid`;
    if (!n) throw new NotFoundException('Marketer not found');
    return { success: true };
  }

  async adjustBalance(id: string, dto: AdjustBalanceDto) {
    const lifetime = dto.addToLifetimeCommission !== false;
    const rows = await this.prisma.$queryRaw<Row[]>`
      UPDATE app_marketers
      SET balance = balance + ${dto.amount},
          total_commission_earned = total_commission_earned + ${lifetime ? dto.amount : 0},
          updated_at = now()
      WHERE id = ${id}::uuid RETURNING *`;
    if (!rows[0]) throw new NotFoundException('Marketer not found');
    return this.marketer(rows[0]);
  }

  // ------------------------------------------------------------ referrals

  async referralsFor(email: string) {
    const rows = await this.prisma.$queryRaw<Row[]>`
      SELECT * FROM marketer_referrals
      WHERE lower(marketer_email) = ${norm(email)}
      ORDER BY created_at DESC`;
    return rows.map((r) => this.referral(r));
  }

  async approveReferral(id: string, commission: number, adminId: string) {
    return this.prisma.$transaction(async (tx) => {
      const refs = await tx.$queryRaw<Row[]>`
        SELECT * FROM marketer_referrals WHERE id = ${id}::uuid FOR UPDATE`;
      const ref = refs[0];
      if (!ref) throw new NotFoundException('Referral not found');
      if (ref.status === 'approved') return this.referral(ref);
      const updated = await tx.$queryRaw<Row[]>`
        UPDATE marketer_referrals
        SET status = 'approved', approved_at = now(), commission_amount = ${commission},
            approving_admin_id = ${adminId}, updated_at = now()
        WHERE id = ${id}::uuid RETURNING *`;
      await tx.$executeRaw`
        UPDATE app_marketers
        SET balance = balance + ${commission},
            total_commission_earned = total_commission_earned + ${commission},
            total_referrals_approved = total_referrals_approved + 1,
            total_referrals_pending = GREATEST(total_referrals_pending - 1, 0),
            updated_at = now()
        WHERE lower(email) = ${norm(ref.marketer_email)}`;
      return this.referral(updated[0]);
    });
  }

  async rejectReferral(id: string, reason?: string) {
    const rows = await this.prisma.$queryRaw<Row[]>`
      UPDATE marketer_referrals
      SET status = 'rejected', notes = ${reason ?? null}, updated_at = now()
      WHERE id = ${id}::uuid RETURNING *`;
    if (!rows[0]) throw new NotFoundException('Referral not found');
    return this.referral(rows[0]);
  }

  // -------------------------------------------------------------- rewards

  async config() {
    const rows = await this.prisma.$queryRaw<Row[]>`
      SELECT settings FROM admin_settings WHERE id = 'admin_settings'`;
    return (rows[0]?.settings as Record<string, unknown>) ?? {};
  }

  async setConfig(dto: RewardConfigDto, adminId: string) {
    const patch = {
      marketerMonthlyTarget: dto.monthlyTargetSubscriptions,
      marketerTargetBonusAmount: dto.targetBonusAmount,
      marketerRank1BonusAmount: dto.rank1BonusAmount,
      marketerRank2BonusAmount: dto.rank2BonusAmount,
      marketerRank3BonusAmount: dto.rank3BonusAmount,
      marketerSubscriptionCommissionRate: dto.subscriptionCommissionRate,
      marketerExpiryWarningDays: dto.expiryWarningDays,
    };
    const json = JSON.stringify(patch);
    await this.prisma.$executeRaw`
      INSERT INTO admin_settings (id, settings, updated_by, updated_at)
      VALUES ('admin_settings', ${json}::jsonb, ${adminId}::uuid, now())
      ON CONFLICT (id) DO UPDATE
      SET settings = COALESCE(admin_settings.settings, '{}'::jsonb) || ${json}::jsonb,
          updated_by = ${adminId}::uuid, updated_at = now()`;
    return this.config();
  }

  async creditReward(dto: CreditRewardDto, adminId: string) {
    const userId = dto.userId.trim();
    const approvalTime = dto.approvedAt ? new Date(dto.approvedAt) : new Date();
    if (Number.isNaN(approvalTime.getTime())) {
      throw new BadRequestException('approvedAt is not a valid date');
    }
    const uuid = /^[0-9a-f-]{36}$/i;

    let businessId = (dto.businessId ?? '').trim();
    let profile: Row | undefined;
    if (uuid.test(userId)) {
      profile = (
        await this.prisma.$queryRaw<Row[]>`
          SELECT id, email, referral_email, current_business_id::text AS current_business_id
          FROM profiles WHERE id = ${userId}::uuid`
      )[0];
    }
    if (!businessId) businessId = profile?.current_business_id ?? '';
    let business: Row | undefined;
    if (uuid.test(businessId)) {
      business = (
        await this.prisma.$queryRaw<Row[]>`
          SELECT id, name, referral_email FROM businesses WHERE id = ${businessId}::uuid`
      )[0];
    }

    const marketerEmail = norm(
      dto.marketerEmail || profile?.referral_email || business?.referral_email,
    );
    if (!marketerEmail) return { credited: false, reason: 'no_marketer' };

    const marketers = await this.prisma.$queryRaw<Row[]>`
      SELECT * FROM app_marketers WHERE lower(email) = ${marketerEmail} LIMIT 1`;
    const marketer = marketers[0];
    if (!marketer) return { credited: false, reason: 'marketer_not_found' };

    const cfg = await this.config();
    const defaultRate = Number(cfg['marketerSubscriptionCommissionRate'] ?? 0.1);
    const rate =
      marketer.commission_rate_override !== null &&
      marketer.commission_rate_override !== undefined
        ? num(marketer.commission_rate_override)
        : defaultRate;
    const commission = dto.amount * rate;
    if (commission <= 0) return { credited: false, reason: 'zero_commission' };

    const keySource = dto.requestId?.trim()
      ? `request_${dto.requestId.trim()}`
      : dto.transactionId?.trim()
        ? `tx_${dto.transactionId.trim()}`
        : `fallback_${userId}_${businessId}_${dto.planId}_${approvalTime.getTime()}`;
    const rewardId = keySource.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 200);
    const periodKey = `${approvalTime.getUTCFullYear()}-${String(approvalTime.getUTCMonth() + 1).padStart(2, '0')}`;
    const userEmail = dto.userEmail?.trim() || profile?.email || '';
    const businessName = dto.businessName?.trim() || business?.name || '';
    const approvedBy = dto.approvedBy?.trim() || adminId;

    return this.prisma.$transaction(async (tx) => {
      const dup = await tx.$queryRaw<Row[]>`
        SELECT id FROM marketer_reward_ledger WHERE id = ${rewardId}`;
      if (dup.length) return { credited: true, duplicate: true };

      const refs = uuid.test(userId)
        ? await tx.$queryRaw<Row[]>`
            SELECT * FROM marketer_referrals
            WHERE user_id = ${userId}::uuid AND lower(marketer_email) = ${marketerEmail}`
        : [];
      const firstActivation = !refs.some((r) => r.status === 'approved');
      const rewardType = firstActivation
        ? 'new_subscription_commission'
        : 'renewal_commission';

      await tx.$executeRaw`
        INSERT INTO marketer_reward_ledger
          (id, marketer_id, marketer_email, user_id, user_email, business_id, business_name,
           plan_id, amount, reward_type, period_key, awarded_at, source_request_id,
           source_transaction_id, approved_by, status, is_first_activation)
        VALUES (${rewardId}, ${marketer.id}::uuid, ${marketerEmail}, ${userId}, ${userEmail},
                ${businessId || null}, ${businessName}, ${dto.planId}, ${commission},
                ${rewardType}, ${periodKey}, ${approvalTime}, ${dto.requestId ?? null},
                ${dto.transactionId ?? null}, ${approvedBy}, 'awarded', ${firstActivation})`;

      await tx.$executeRaw`
        UPDATE app_marketers
        SET balance = balance + ${commission},
            total_commission_earned = total_commission_earned + ${commission},
            total_referrals_approved = total_referrals_approved + ${firstActivation ? 1 : 0},
            total_referrals_pending = CASE WHEN ${firstActivation}
              THEN GREATEST(total_referrals_pending - 1, 0) ELSE total_referrals_pending END,
            updated_at = now()
        WHERE id = ${marketer.id}::uuid`;

      if (refs.length) {
        await tx.$executeRaw`
          UPDATE marketer_referrals
          SET status = 'approved', commission_amount = ${commission}, approved_at = ${approvalTime},
              approving_admin_id = ${approvedBy}, user_email = ${userEmail},
              business_id = COALESCE(${uuid.test(businessId) ? businessId : null}::uuid, business_id),
              updated_at = now()
          WHERE user_id = ${userId}::uuid AND lower(marketer_email) = ${marketerEmail}`;
      } else {
        await tx.$executeRaw`
          INSERT INTO marketer_referrals
            (marketer_id, marketer_email, user_id, user_email, business_id, status,
             commission_amount, approved_at, approving_admin_id, created_at)
          VALUES (${marketer.id}::uuid, ${marketerEmail},
                  ${uuid.test(userId) ? userId : null}::uuid, ${userEmail},
                  ${uuid.test(businessId) ? businessId : null}::uuid, 'approved',
                  ${commission}, ${approvalTime}, ${approvedBy}, ${approvalTime})`;
      }
      return { credited: true, amount: commission, rewardType };
    });
  }

  // ------------------------------------------------------------- overview

  /**
   * Everything the admin marketing screen derives its numbers from, shaped
   * like the documents the app used to read from Firestore. Only people and
   * businesses that are linked to a marketer are included.
   */
  async overview() {
    const [marketers, referrals, rewards, config] = await Promise.all([
      this.list(),
      this.prisma.$queryRaw<Row[]>`SELECT * FROM marketer_referrals ORDER BY created_at DESC`,
      this.prisma.$queryRaw<Row[]>`SELECT * FROM marketer_reward_ledger ORDER BY awarded_at DESC`,
      this.config(),
    ]);

    const users = await this.prisma.$queryRaw<Row[]>`
      SELECT p.id::text AS id, p.email, p.full_name, p.phone_number, p.referral_email,
             p.current_business_id::text AS current_business_id,
             p.subscription_status, p.has_active_subscription, p.subscription_end_date,
             p.created_at, p.updated_at
      FROM profiles p
      WHERE p.referral_email IS NOT NULL
         OR p.id IN (SELECT user_id FROM marketer_referrals WHERE user_id IS NOT NULL)
         OR p.id IN (SELECT owner_id FROM businesses WHERE referral_email IS NOT NULL)`;
    const userIds = users.map((u) => u.id);
    const businesses = await this.prisma.$queryRaw<Row[]>`
      SELECT b.id::text AS id, b.owner_id::text AS owner_id, b.name, b.business_type,
             b.referral_email, b.is_subscription_active, b.subscription_status,
             b.subscription_end_date, b.created_at, b.updated_at
      FROM businesses b
      WHERE b.referral_email IS NOT NULL
         ${userIds.length ? Prisma.sql`OR b.owner_id::text IN (${Prisma.join(userIds)})` : Prisma.empty}`;

    return {
      marketers,
      users: users.map((u) => ({
        id: u.id,
        email: u.email,
        fullName: u.full_name,
        name: u.full_name,
        phoneNumber: u.phone_number,
        phone: u.phone_number,
        referralEmail: u.referral_email,
        currentBusinessId: u.current_business_id,
        subscriptionStatus: u.subscription_status,
        hasActiveSubscription: u.has_active_subscription === true,
        subscriptionEndDate: iso(u.subscription_end_date),
        createdAt: iso(u.created_at),
        updatedAt: iso(u.updated_at),
      })),
      businesses: businesses.map((b) => ({
        id: b.id,
        ownerId: b.owner_id,
        name: b.name,
        businessName: b.name,
        type: b.business_type,
        businessType: b.business_type,
        referralEmail: b.referral_email,
        isSubscriptionActive: b.is_subscription_active === true,
        subscriptionStatus: b.subscription_status,
        subscriptionEndDate: iso(b.subscription_end_date),
        createdAt: iso(b.created_at),
        updatedAt: iso(b.updated_at),
      })),
      referrals: referrals.map((r) => this.referral(r)),
      rewards: rewards.map((r) => this.reward(r)),
      settings: config,
    };
  }

  // ----------------------------------------- marketer: register on behalf

  async registerUser(marketerId: string, dto: RegisterReferredUserDto) {
    const marketer = await this.get(marketerId);
    const email = norm(dto.email);
    const dup = await this.prisma.$queryRaw<Row[]>`
      SELECT id FROM profiles WHERE lower(email) = ${email}`;
    if (dup.length) {
      throw new ConflictException('An account with this email already exists');
    }
    const hashed = await hash(dto.password, 10);
    return this.prisma.$transaction(async (tx) => {
      const created = await tx.$queryRaw<Row[]>`
        INSERT INTO profiles (email, full_name, phone_number, password_hash, referral_email)
        VALUES (${email}, ${dto.fullName.trim()}, ${dto.phoneNumber?.trim() || null},
                ${hashed}, ${marketer.email})
        RETURNING id::text AS id`;
      const userId = created[0].id;
      await tx.$executeRaw`
        INSERT INTO marketer_referrals (marketer_id, marketer_email, user_id, user_email, status)
        VALUES (${marketerId}::uuid, ${marketer.email}, ${userId}::uuid, ${email}, 'pending')`;
      await tx.$executeRaw`
        UPDATE app_marketers
        SET total_referrals_pending = total_referrals_pending + 1, updated_at = now()
        WHERE id = ${marketerId}::uuid`;
      return { userId };
    });
  }

  async registerBusiness(marketerId: string, dto: RegisterReferredBusinessDto) {
    const marketer = await this.get(marketerId);
    if (!/^[0-9a-f-]{36}$/i.test(dto.userId)) {
      throw new BadRequestException('userId is not valid');
    }
    const owned = await this.prisma.$queryRaw<Row[]>`
      SELECT r.id FROM marketer_referrals r
      WHERE r.user_id = ${dto.userId}::uuid AND lower(r.marketer_email) = ${norm(marketer.email)}
      LIMIT 1`;
    if (!owned.length) {
      throw new NotFoundException('That user was not registered by this marketer');
    }
    const users = await this.prisma.$queryRaw<Row[]>`
      SELECT full_name, phone_number FROM profiles WHERE id = ${dto.userId}::uuid`;
    const user = users[0];
    if (!user) throw new NotFoundException('User not found');
    const settings = JSON.stringify(dto.settings ?? {});
    const phone = dto.phone?.trim() || user.phone_number || null;

    return this.prisma.$transaction(async (tx) => {
      const biz = await tx.$queryRaw<Row[]>`
        INSERT INTO businesses
          (name, business_type, owner_id, owner_name, address, phone, referral_email,
           subscription_status, business_class, settings)
        VALUES (${dto.businessName.trim()}, ${dto.businessType.trim()}, ${dto.userId}::uuid,
                ${user.full_name}, ${dto.address ?? null}, ${phone}, ${marketer.email},
                'pending', ${dto.businessClass ?? 'tier1'}, ${settings}::jsonb)
        RETURNING id::text AS id`;
      const businessId = biz[0].id;
      await tx.$executeRaw`
        INSERT INTO business_members (user_id, business_id, role, is_owner, is_active)
        VALUES (${dto.userId}::uuid, ${businessId}::uuid, 'owner', true, true)`;
      await tx.$executeRaw`
        UPDATE profiles SET current_business_id = ${businessId}::uuid, updated_at = now()
        WHERE id = ${dto.userId}::uuid`;
      await tx.$executeRaw`
        UPDATE marketer_referrals SET business_id = ${businessId}::uuid, updated_at = now()
        WHERE user_id = ${dto.userId}::uuid AND lower(marketer_email) = ${norm(marketer.email)}`;
      return { businessId };
    });
  }
}
