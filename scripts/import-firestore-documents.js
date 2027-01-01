#!/usr/bin/env node
/**
 * One-off import of Firestore subcollections businesses/{id}/{collection}
 * into the business_documents table (collections listed in
 * src/business-documents/collections.ts).
 *
 *   npm i --no-save firebase-admin pg
 *   DATABASE_URL=postgres://... node scripts/import-firestore-documents.js \
 *     --service-account ./firebase-service-account.json            # dry run
 *   ... --apply                                                    # write
 *   ... --business <firestoreId|uuid>                              # one business
 *   ... --collection gym_members                                   # one collection
 *
 * Row id = Firestore document id, so re-running is safe: existing rows are
 * left alone (ON CONFLICT DO NOTHING). Timestamps become ISO-8601 strings.
 * Dry run (default) rolls everything back. Never commit the key file.
 */
const fsNode = require('fs');
const path = require('path');
const { Client } = require('pg');
const admin = require('firebase-admin');

const args = process.argv.slice(2);
const opt = (n) => {
  const i = args.indexOf(`--${n}`);
  return i >= 0 ? args[i + 1] : undefined;
};
const APPLY = args.includes('--apply');
const ONLY = opt('business');
const ONLY_COLLECTION = opt('collection');
const saPath = opt('service-account');
if (!saPath || !process.env.DATABASE_URL) {
  console.error('Need --service-account <file> and DATABASE_URL');
  process.exit(1);
}

// Keep the list in one place: read it from the backend source.
const src = fsNode.readFileSync(
  path.join(__dirname, '../src/business-documents/collections.ts'),
  'utf8',
);
const setBody = src.slice(src.indexOf('new Set<string>(['), src.indexOf(']);'));
const COLLECTIONS = [...setBody.matchAll(/'([A-Za-z0-9_]+)'/g)].map((m) => m[1]);

admin.initializeApp({
  credential: admin.credential.cert(require(path.resolve(saPath))),
});
const fs = admin.firestore();

function plain(v) {
  if (v === null || v === undefined) return null;
  if (typeof v.toDate === 'function') return v.toDate().toISOString(); // Timestamp
  if (typeof v.latitude === 'number' && typeof v.longitude === 'number')
    return { lat: v.latitude, lng: v.longitude }; // GeoPoint
  if (typeof v.path === 'string' && typeof v.id === 'string') return v.path; // DocumentReference
  if (Buffer.isBuffer(v) || v instanceof Uint8Array) return null; // Bytes: dropped
  if (Array.isArray(v)) return v.map(plain);
  if (typeof v === 'object')
    return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, plain(x)]));
  return v;
}

// Where each collection lived in Firestore. Most are businesses/{id}/{name};
// wholesale used the plain inventory/sales subcollections, and auto repair used
// top-level collections filtered by a businessId field.
function sourceFor(fid, name) {
  if (name === 'wholesale_inventory')
    return fs.collection('businesses').doc(fid).collection('inventory');
  if (name === 'wholesale_sales')
    return fs.collection('businesses').doc(fid).collection('sales');
  const renamed = {
    salon_sales: 'sales', salon_inventory: 'inventory', barber_sales: 'sales',
    agri_inventory: 'inventory', agri_market_prices: 'market_prices',
    agri_suppliers: 'suppliers', agri_feed_usage: 'feed_usage',
  };
  if (renamed[name])
    return fs.collection('businesses').doc(fid).collection(renamed[name]);
  if (name === 'drink_brewing_logs')
    return fs.collection('brewingLogs').where('businessId', '==', fid);
  if (name === 'wholesale_orders')
    return fs.collection('wholesaleOrders').where('businessId', '==', fid);
  if (name === 'worker_profiles')
    return fs.collection('workers').where('businessId', '==', fid);
  if (name === 'attendance_punches' || name === 'attendance_punches_unmatched')
    return fs.collection(name).where('businessId', '==', fid);
  if (name === 'agri_orders')
    return fs.collection('orders').where('businessId', '==', fid);
  if (name.startsWith('auto_'))
    return fs.collection(name.slice(5)).where('businessId', '==', fid);
  return fs.collection('businesses').doc(fid).collection(name);
}

async function main() {
  const pg = new Client({ connectionString: process.env.DATABASE_URL });
  await pg.connect();
  await pg.query('BEGIN');
  const totals = {};
  try {
    const { rows: businesses } = await pg.query(
      `SELECT id, legacy_firestore_id, name FROM businesses
        WHERE ($1::text IS NULL OR id::text = $1 OR legacy_firestore_id = $1)`,
      [ONLY ?? null],
    );
    console.log(`${businesses.length} business(es); ${COLLECTIONS.length} collections`);

    for (const b of businesses) {
      const fsIds = [...new Set([b.legacy_firestore_id, b.id].filter(Boolean))];
      for (const name of COLLECTIONS) {
        if (ONLY_COLLECTION && name !== ONLY_COLLECTION) continue;
        for (const fid of fsIds) {
          const snap = await sourceFor(fid, name).get();
          for (const d of snap.docs) {
            const data = plain(d.data());
            const res = await pg.query(
              `INSERT INTO business_documents (business_id, collection, id, data)
               VALUES ($1, $2, $3, $4::jsonb)
               ON CONFLICT DO NOTHING`,
              [b.id, name, d.id.slice(0, 128), JSON.stringify(data)],
            );
            const key = res.rowCount ? name : `${name} (already there)`;
            totals[key] = (totals[key] || 0) + 1;
          }
        }
      }
    }
    console.log(totals);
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
