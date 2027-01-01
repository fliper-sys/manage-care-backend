#!/usr/bin/env node
/**
 * One-off import of the marketer program from Firestore:
 *   app_marketers          -> app_marketers
 *   referrals              -> marketer_referrals
 *   marketer_reward_ledger -> marketer_reward_ledger
 *   users/businesses       -> profiles.referral_email / businesses.referral_email
 *                             (from their referralEmail or referredBy field)
 *
 *   npm i --no-save firebase-admin pg
 *   DATABASE_URL=postgres://... node scripts/import-firestore-marketers.js \
 *     --service-account ./firebase-service-account.json            # dry run
 *   ... --apply                                                    # write
 *
 * Safe to re-run: marketers match on lower(email), referrals on their
 * Firestore id, ledger rows on their id; existing rows are left alone.
 * Balances and totals are copied as they were in Firestore, not recomputed.
 * Password hashes are copied as they are (legacy SHA-256 works; the server
 * upgrades each one to bcrypt on that marketer's next login).
 * Users and businesses are matched through legacy_firestore_id (or by email
 * for users); ones that can't be matched are reported, not guessed.
 * Dry run (default) rolls everything back. Never commit the key file.
 */
const path = require('path');
const { Client } = require('pg');
const admin = require('firebase-admin');

const args = process.argv.slice(2);
const opt = (n) => {
  const i = args.indexOf(`--${n}`);
  return i >= 0 ? args[i + 1] : undefined;
};
const APPLY = args.includes('--apply');
const saPath = opt('service-account');
if (!saPath || !process.env.DATABASE_URL) {
  console.error('Need --service-account <file> and DATABASE_URL');
  process.exit(1);
}
admin.initializeApp({
  credential: admin.credential.cert(require(path.resolve(saPath))),
});
const fs = admin.firestore();

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const norm = (v) => String(v ?? '').trim().toLowerCase();
const date = (v) => {
  if (!v) return null;
  if (typeof v.toDate === 'function') return v.toDate();
  const d = new Date(v);
  return Number.isNaN(d.getTime()) ? null : d;
};
const num = (v) => (typeof v === 'number' ? v : Number(v) || 0);

async function main() {
  const pg = new Client({ connectionString: process.env.DATABASE_URL });
  await pg.connect();
  await pg.query('BEGIN');
  const t = {};
  const bump = (k) => (t[k] = (t[k] || 0) + 1);
  const unmatched = [];
  try {
    // ---- id lookups
    const profileByLegacy = new Map();
    const profileByEmail = new Map();
    for (const r of (await pg.query(
      'SELECT id::text, lower(email) AS email, legacy_firestore_id FROM profiles',
    )).rows) {
      if (r.legacy_firestore_id) profileByLegacy.set(r.legacy_firestore_id, r.id);
      if (r.email) profileByEmail.set(r.email, r.id);
    }
    const businessByLegacy = new Map();
    for (const r of (await pg.query(
      'SELECT id::text, legacy_firestore_id FROM businesses',
    )).rows) {
      if (r.legacy_firestore_id) businessByLegacy.set(r.legacy_firestore_id, r.id);
    }
    const resolveUser = (fid, email) =>
      (fid && (profileByLegacy.get(fid) || (UUID.test(fid) ? fid : null))) ||
      (email && profileByEmail.get(norm(email))) ||
      null;
    const resolveBusiness = (fid) =>
      (fid && (businessByLegacy.get(fid) || (UUID.test(fid) ? fid : null))) || null;

    // ---- marketers
    const marketerIdByEmail = new Map();
    for (const d of (await fs.collection('app_marketers').get()).docs) {
      const m = d.data();
      const email = norm(m.email);
      if (!email) {
        unmatched.push(`marketer ${d.id}: no email`);
        continue;
      }
      const res = await pg.query(
        `INSERT INTO app_marketers
           (name, email, phone, is_active, password_hash, balance, total_commission_earned,
            total_referrals_approved, total_referrals_pending, commission_rate_override,
            profile_photo_url, last_login_at, created_at, updated_at)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,COALESCE($13, now()),COALESCE($14, now()))
         ON CONFLICT ((lower(email))) DO NOTHING
         RETURNING id`,
        [
          m.fullName || m.name || '', email, m.phoneNumber || m.phone || null,
          m.isActive !== false, m.password || null, num(m.balance),
          num(m.totalCommissionEarned), num(m.totalReferralsApproved),
          num(m.totalReferralsPending),
          m.commissionRateOverride == null ? null : num(m.commissionRateOverride),
          m.profilePhotoUrl || null, date(m.lastLoginAt), date(m.createdAt),
          date(m.updatedAt),
        ],
      );
      bump(res.rowCount ? 'marketers imported' : 'marketers already there');
    }
    for (const r of (await pg.query('SELECT id::text, lower(email) AS email FROM app_marketers')).rows) {
      marketerIdByEmail.set(r.email, r.id);
    }

    // ---- referrals
    for (const d of (await fs.collection('referrals').get()).docs) {
      const r = d.data();
      const email = norm(r.marketerEmail);
      const userId = resolveUser(r.userId, r.userEmail);
      const businessId = resolveBusiness(r.businessId);
      if (r.userId && !userId) unmatched.push(`referral ${d.id}: user ${r.userId} not in Postgres`);
      const res = await pg.query(
        `INSERT INTO marketer_referrals
           (marketer_id, marketer_email, user_id, user_email, business_id, status,
            commission_amount, notes, approving_admin_id, approved_at, created_at, updated_at,
            legacy_firestore_id)
         VALUES ($1::uuid,$2,$3::uuid,$4,$5::uuid,$6,$7,$8,$9,$10,COALESCE($11, now()),COALESCE($12, now()),$13)
         ON CONFLICT (legacy_firestore_id) WHERE legacy_firestore_id IS NOT NULL DO NOTHING`,
        [
          marketerIdByEmail.get(email) || null, email, userId, r.userEmail || null,
          businessId, r.status || 'pending', num(r.commissionAmount), r.notes || null,
          r.approvingAdminId || null, date(r.approvedAt), date(r.createdAt),
          date(r.updatedAt), d.id,
        ],
      );
      bump(res.rowCount ? 'referrals imported' : 'referrals already there');
    }

    // ---- reward ledger
    for (const d of (await fs.collection('marketer_reward_ledger').get()).docs) {
      const r = d.data();
      const email = norm(r.marketerEmail);
      const res = await pg.query(
        `INSERT INTO marketer_reward_ledger
           (id, marketer_id, marketer_email, user_id, user_email, business_id, business_name,
            plan_id, amount, reward_type, period_key, awarded_at, source_request_id,
            source_transaction_id, approved_by, status, is_first_activation, created_at)
         VALUES ($1,$2::uuid,$3,$4,$5,$6,$7,$8,$9,$10,$11,COALESCE($12, now()),$13,$14,$15,$16,$17,COALESCE($18, now()))
         ON CONFLICT (id) DO NOTHING`,
        [
          d.id.slice(0, 200), marketerIdByEmail.get(email) || null, email,
          r.userId || null, r.userEmail || null, r.businessId || null,
          r.businessName || null, r.planId || null, num(r.amount),
          r.rewardType || 'commission', r.periodKey || null,
          date(r.awardedAt) || date(r.createdAt), r.sourceRequestId || null,
          r.sourceTransactionId || null, r.approvedBy || null, r.status || 'awarded',
          r.isFirstActivation === true, date(r.createdAt),
        ],
      );
      bump(res.rowCount ? 'ledger rows imported' : 'ledger rows already there');
    }

    // ---- who each user / business was referred by
    for (const d of (await fs.collection('users').get()).docs) {
      const u = d.data();
      const ref = norm(u.referralEmail || u.referredBy);
      if (!ref) continue;
      const id = resolveUser(d.id, u.email);
      if (!id) {
        unmatched.push(`user ${d.id} (${u.email || 'no email'}): not in Postgres`);
        continue;
      }
      const res = await pg.query(
        'UPDATE profiles SET referral_email = $1 WHERE id = $2::uuid AND referral_email IS NULL',
        [ref, id],
      );
      bump(res.rowCount ? 'users linked to a marketer' : 'users already linked');
    }
    for (const d of (await fs.collection('businesses').get()).docs) {
      const b = d.data();
      const ref = norm(b.referralEmail || b.referredBy);
      if (!ref) continue;
      const id = resolveBusiness(d.id);
      if (!id) {
        unmatched.push(`business ${d.id} (${b.name || b.businessName || ''}): not in Postgres`);
        continue;
      }
      const res = await pg.query(
        'UPDATE businesses SET referral_email = $1 WHERE id = $2::uuid AND referral_email IS NULL',
        [ref, id],
      );
      bump(res.rowCount ? 'businesses linked to a marketer' : 'businesses already linked');
    }

    console.log(t);
    if (unmatched.length) {
      console.log(`\n${unmatched.length} item(s) could not be matched:`);
      unmatched.slice(0, 50).forEach((l) => console.log('  ' + l));
      if (unmatched.length > 50) console.log(`  ...and ${unmatched.length - 50} more`);
    }
    if (APPLY) {
      await pg.query('COMMIT');
      console.log('Committed.');
    } else {
      await pg.query('ROLLBACK');
      console.log('Dry run: rolled back. Re-run with --apply to write.');
    }
  } catch (e) {
    await pg.query('ROLLBACK');
    console.error(e);
    process.exitCode = 1;
  } finally {
    await pg.end();
  }
}
main();
