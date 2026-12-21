-- Additive only: the old Express server does not use these columns.
ALTER TABLE "device_tokens" ADD COLUMN IF NOT EXISTS "fcm_token" TEXT;
CREATE INDEX IF NOT EXISTS "idx_device_tokens_fcm_token" ON "device_tokens" ("fcm_token");
ALTER TABLE "profiles" ADD COLUMN IF NOT EXISTS "push_enabled" BOOLEAN DEFAULT true;
