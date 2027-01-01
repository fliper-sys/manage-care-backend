-- Marketer program: credentials, balances, referrals and the reward ledger.
ALTER TABLE "app_marketers"
  ADD COLUMN IF NOT EXISTS "password_hash" TEXT,
  ADD COLUMN IF NOT EXISTS "balance" DECIMAL(14,2) NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS "total_commission_earned" DECIMAL(14,2) NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS "total_referrals_approved" INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS "total_referrals_pending" INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS "commission_rate_override" DECIMAL(6,4),
  ADD COLUMN IF NOT EXISTS "profile_photo_url" TEXT,
  ADD COLUMN IF NOT EXISTS "last_login_at" TIMESTAMPTZ(6);

CREATE UNIQUE INDEX IF NOT EXISTS "idx_app_marketers_email_lower"
  ON "app_marketers" (lower("email"));

ALTER TABLE "profiles" ADD COLUMN IF NOT EXISTS "referral_email" TEXT;
ALTER TABLE "businesses" ADD COLUMN IF NOT EXISTS "referral_email" TEXT;

CREATE TABLE IF NOT EXISTS "marketer_referrals" (
  "id" UUID NOT NULL DEFAULT uuid_generate_v4(),
  "marketer_id" UUID,
  "marketer_email" TEXT NOT NULL,
  "user_id" UUID,
  "user_email" TEXT,
  "business_id" UUID,
  "status" TEXT NOT NULL DEFAULT 'pending',
  "commission_amount" DECIMAL(14,2) NOT NULL DEFAULT 0,
  "notes" TEXT,
  "approving_admin_id" TEXT,
  "approved_at" TIMESTAMPTZ(6),
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT now(),
  "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT now(),
  CONSTRAINT "marketer_referrals_pkey" PRIMARY KEY ("id")
);
CREATE INDEX IF NOT EXISTS "idx_marketer_referrals_email" ON "marketer_referrals" (lower("marketer_email"));
CREATE INDEX IF NOT EXISTS "idx_marketer_referrals_user" ON "marketer_referrals" ("user_id");

CREATE TABLE IF NOT EXISTS "marketer_reward_ledger" (
  "id" TEXT NOT NULL,
  "marketer_id" UUID,
  "marketer_email" TEXT NOT NULL,
  "user_id" TEXT,
  "user_email" TEXT,
  "business_id" TEXT,
  "business_name" TEXT,
  "plan_id" TEXT,
  "amount" DECIMAL(14,2) NOT NULL DEFAULT 0,
  "reward_type" TEXT NOT NULL DEFAULT 'commission',
  "period_key" TEXT,
  "awarded_at" TIMESTAMPTZ(6) NOT NULL DEFAULT now(),
  "source_request_id" TEXT,
  "source_transaction_id" TEXT,
  "approved_by" TEXT,
  "status" TEXT NOT NULL DEFAULT 'awarded',
  "is_first_activation" BOOLEAN NOT NULL DEFAULT false,
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT now(),
  CONSTRAINT "marketer_reward_ledger_pkey" PRIMARY KEY ("id")
);
CREATE INDEX IF NOT EXISTS "idx_marketer_reward_ledger_email" ON "marketer_reward_ledger" (lower("marketer_email"));
