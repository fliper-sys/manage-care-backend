-- Replaces Firestore subcollections businesses/{id}/{collection}. Additive only.
CREATE TABLE IF NOT EXISTS "business_documents" (
  "business_id" UUID NOT NULL,
  "collection"  VARCHAR(64) NOT NULL,
  "id"          VARCHAR(128) NOT NULL,
  "data"        JSONB NOT NULL DEFAULT '{}',
  "created_by"  UUID,
  "created_at"  TIMESTAMPTZ(6) NOT NULL DEFAULT now(),
  "updated_at"  TIMESTAMPTZ(6) NOT NULL DEFAULT now(),
  CONSTRAINT "business_documents_pkey" PRIMARY KEY ("business_id", "collection", "id"),
  CONSTRAINT "business_documents_business_id_fkey" FOREIGN KEY ("business_id")
    REFERENCES "businesses"("id") ON DELETE CASCADE ON UPDATE NO ACTION
);
CREATE INDEX IF NOT EXISTS "idx_business_documents_list"
  ON "business_documents" ("business_id", "collection", "created_at" DESC);
