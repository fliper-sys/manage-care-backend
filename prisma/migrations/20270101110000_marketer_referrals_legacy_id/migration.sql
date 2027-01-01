-- Lets the Firestore import be re-run without duplicating referrals.
ALTER TABLE "marketer_referrals" ADD COLUMN IF NOT EXISTS "legacy_firestore_id" TEXT;
CREATE UNIQUE INDEX IF NOT EXISTS "idx_marketer_referrals_legacy"
  ON "marketer_referrals" ("legacy_firestore_id") WHERE "legacy_firestore_id" IS NOT NULL;
