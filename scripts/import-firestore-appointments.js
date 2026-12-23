#!/usr/bin/env node
/**
 * One-off import of salon/barbershop data from Firestore into Postgres.
 *
 *   npm i --no-save firebase-admin
 *   DATABASE_URL=postgres://... node scripts/import-firestore-appointments.js \
 *     --service-account ./firebase-service-account.json            # dry run
 *   ... --apply                                                    # write
 *   ... --business <firestoreId|uuid>                              # one business
 *
 * Reads businesses/{id}/{services,stylists,barbers,appointments}. Safe to
 * re-run: rows are keyed by legacy_firestore_id and existing rows are never
 * overwritten. Dry run (default) does everything inside a transaction that is
 * rolled back, and prints what it would create.
 * Never commit the service-account file.
 */
const { Client } = require('pg');
const admin = require('firebase-admin');

const args = process.argv.slice(2);
const opt = (n) => {
  const i = args.indexOf(`--${n}`);
  return i >= 0 ? args[i + 1] : undefined;
};
const APPLY = args.includes('--apply');
const ONLY = opt('business');
const saPath = opt('service-account');
if (!saPath || !process.env.DATABASE_URL) {
  console.error('Need --service-account <file> and DATABASE_URL');
  process.exit(1);
}

admin.initializeApp({ credential: admin.credential.cert(require(require('path').resolve(saPath))) });
const fs = admin.firestore();

const toDate = (v) =>
  v && typeof v.toDate === 'function' ? v.toDate() : v ? new Date(v) : null;
const num = (v, d = 0) => (Number.isFinite(Number(v)) ? Number(v) : d);
const str = (v, d = '') => (v == null ? d : String(v));
const STATUSES = ['pending', 'confirmed', 'completed', 'cancelled', 'no-show'];

async function main() {
  const pg = new Client({ connectionString: process.env.DATABASE_URL });
  await pg.connect();
  await pg.query('BEGIN');
  const totals = { services: 0, staff: 0, appointments: 0, skipped: 0 };
  try {
    const { rows: businesses } = await pg.query(
      `SELECT id, legacy_firestore_id, name FROM businesses
        WHERE ($1::text IS NULL OR id::text = $1 OR legacy_firestore_id = $1)
          AND ($1::text IS NOT NULL OR business_type ~* '(salon|barber)')`,
      [ONLY ?? null],
    );
    console.log(`${businesses.length} business(es) to process`);

    for (const b of businesses) {
      const fsIds = [b.legacy_firestore_id, b.id].filter(Boolean);
      const base = fsIds
        .map((id) => fs.collection('businesses').doc(id));
      const read = async (name) => {
        const out = [];
        for (const doc of base) {
          const snap = await doc.collection(name).get();
          snap.forEach((d) => out.push({ id: d.id, ...d.data() }));
        }
        return out;
      };
      const [services, stylists, barbers, appointments] = await Promise.all([
        read('services'), read('stylists'), read('barbers'), read('appointments'),
      ]);
      console.log(`\n${b.name} (${b.id}): ${services.length} services, ` +
        `${stylists.length + barbers.length} staff, ${appointments.length} appointments`);

      const upsert = async (table, cols, vals, legacy) => {
        const names = [...cols, 'business_id', 'legacy_firestore_id'];
        const params = [...vals, b.id, legacy];
        const ph = params.map((_, i) => `$${i + 1}`).join(',');
        const ins = await pg.query(
          `INSERT INTO ${table} (${names.join(',')}) VALUES (${ph})
           ON CONFLICT (business_id, legacy_firestore_id)
           WHERE legacy_firestore_id IS NOT NULL DO NOTHING RETURNING id`,
          params,
        );
        if (ins.rowCount) return { id: ins.rows[0].id, created: true };
        const ex = await pg.query(
          `SELECT id FROM ${table} WHERE business_id=$1 AND legacy_firestore_id=$2`,
          [b.id, legacy],
        );
        return { id: ex.rows[0]?.id ?? null, created: false };
      };

      const serviceMap = new Map();
      for (const s of services) {
        const r = await upsert(
          'appointment_services',
          ['name', 'description', 'price', 'duration_minutes', 'category', 'image_url', 'is_active', 'created_at'],
          [str(s.name, 'Service'), str(s.description), num(s.price), Math.max(1, num(s.durationMinutes, 60)),
           str(s.category, 'general'), s.imageUrl ?? null, s.isActive !== false, toDate(s.createdAt) ?? new Date()],
          s.id,
        );
        serviceMap.set(s.id, r.id);
        if (r.created) totals.services++;
      }

      const staffMap = new Map();
      for (const s of [...stylists, ...barbers]) {
        const r = await upsert(
          'appointment_staff',
          ['name', 'email', 'phone', 'specialization', 'service_ids', 'commission_percentage', 'rating', 'is_active', 'created_at'],
          [str(s.name ?? s.fullName, 'Staff'), s.email || null, s.phone ?? s.phoneNumber ?? null,
           str(s.specialization, 'stylist'),
           JSON.stringify((Array.isArray(s.serviceIds) ? s.serviceIds : []).map((x) => serviceMap.get(x)).filter(Boolean)),
           Math.min(100, Math.max(0, num(s.commissionPercentage))), Math.min(5, Math.max(0, num(s.rating))),
           s.isActive !== false, toDate(s.createdAt) ?? new Date()],
          s.id,
        );
        staffMap.set(s.id, r.id);
        if (r.created) totals.staff++;
      }

      for (const a of appointments) {
        const when = toDate(a.appointmentTime);
        if (!when || isNaN(when)) { totals.skipped++; continue; }
        const staffRef = a.stylistId ?? a.barberId;
        const r = await upsert(
          'appointments',
          ['client_name', 'client_phone', 'client_email', 'service_id', 'service_name', 'service_price',
           'staff_id', 'staff_name', 'appointment_time', 'duration_minutes', 'status', 'notes',
           'amount_paid', 'payment_method', 'tip_amount', 'created_at'],
          [str(a.clientName, 'Client'), str(a.clientPhone), str(a.clientEmail),
           serviceMap.get(a.serviceId) ?? null, str(a.serviceName), num(a.servicePrice),
           staffMap.get(staffRef) ?? null, str(a.stylistName ?? a.barberName), when,
           Math.max(1, num(a.durationMinutes, 60)), STATUSES.includes(a.status) ? a.status : 'pending',
           a.notes ?? null, a.amountPaid == null ? null : num(a.amountPaid), a.paymentMethod ?? null,
           a.tipAmount == null ? null : num(a.tipAmount), toDate(a.createdAt) ?? new Date()],
          a.id,
        );
        if (r.created) totals.appointments++;
      }
    }

    console.log(`\n${APPLY ? 'Created' : 'Would create'}:`, totals);
    await pg.query(APPLY ? 'COMMIT' : 'ROLLBACK');
    if (!APPLY) console.log('Dry run: nothing was written. Re-run with --apply.');
  } catch (e) {
    await pg.query('ROLLBACK');
    throw e;
  } finally {
    await pg.end();
  }
}

main().catch((e) => { console.error(e); process.exit(1); });
