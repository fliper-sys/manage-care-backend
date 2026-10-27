CREATE TABLE IF NOT EXISTS "teams" (
    "id" SERIAL NOT NULL,
    "business_id" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "description" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "teams_pkey" PRIMARY KEY ("id")
);

CREATE INDEX IF NOT EXISTS "teams_business_id_idx" ON "teams"("business_id");

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_constraint
    WHERE conname = 'teams_business_id_fkey'
      AND conrelid = '"teams"'::regclass
  ) THEN
    ALTER TABLE "teams"
    ADD CONSTRAINT "teams_business_id_fkey"
    FOREIGN KEY ("business_id")
    REFERENCES "businesses"("id")
    ON DELETE CASCADE
    ON UPDATE CASCADE;
  END IF;
END;
$$;

ALTER TABLE "workers"
ADD COLUMN IF NOT EXISTS "teamId" INTEGER;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_constraint
    WHERE conname = 'workers_teamId_fkey'
      AND conrelid = '"workers"'::regclass
  ) THEN
    ALTER TABLE "workers"
    ADD CONSTRAINT "workers_teamId_fkey"
    FOREIGN KEY ("teamId")
    REFERENCES "teams"("id")
    ON DELETE SET NULL
    ON UPDATE CASCADE;
  END IF;
END;
$$;
