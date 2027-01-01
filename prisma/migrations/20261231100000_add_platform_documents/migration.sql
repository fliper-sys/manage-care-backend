-- Replaces top-level Firestore collections (installation requests, batch operations).
-- Additive only.
CREATE TABLE IF NOT EXISTS "platform_documents" (
  "collection" VARCHAR(64) NOT NULL,
  "id"         VARCHAR(128) NOT NULL,
  "owner_id"   UUID,
  "data"       JSONB NOT NULL DEFAULT '{}',
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT now(),
  "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT now(),
  CONSTRAINT "platform_documents_pkey" PRIMARY KEY ("collection", "id")
);
CREATE INDEX IF NOT EXISTS "idx_platform_documents_owner"
  ON "platform_documents" ("collection", "owner_id", "created_at" DESC);
