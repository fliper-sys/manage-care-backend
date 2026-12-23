CREATE TABLE IF NOT EXISTS "appointment_services" (
  "id" UUID NOT NULL DEFAULT uuid_generate_v4(),
  "business_id" UUID NOT NULL,
  "name" TEXT NOT NULL,
  "description" TEXT NOT NULL DEFAULT '',
  "price" DECIMAL(12,2) NOT NULL DEFAULT 0,
  "duration_minutes" INTEGER NOT NULL DEFAULT 60,
  "category" TEXT NOT NULL DEFAULT 'general',
  "image_url" TEXT,
  "is_active" BOOLEAN NOT NULL DEFAULT true,
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT now(),
  "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT now(),
  "legacy_firestore_id" TEXT,
  CONSTRAINT "appointment_services_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "appointment_services_business_id_fkey" FOREIGN KEY ("business_id") REFERENCES "businesses"("id") ON DELETE CASCADE ON UPDATE NO ACTION
);
CREATE INDEX IF NOT EXISTS "idx_appointment_services_business" ON "appointment_services"("business_id");

CREATE TABLE IF NOT EXISTS "appointment_staff" (
  "id" UUID NOT NULL DEFAULT uuid_generate_v4(),
  "business_id" UUID NOT NULL,
  "name" TEXT NOT NULL,
  "email" TEXT,
  "phone" TEXT,
  "specialization" TEXT NOT NULL DEFAULT 'stylist',
  "service_ids" JSONB NOT NULL DEFAULT '[]',
  "commission_percentage" DECIMAL(5,2) NOT NULL DEFAULT 0,
  "rating" DECIMAL(3,2) NOT NULL DEFAULT 0,
  "is_active" BOOLEAN NOT NULL DEFAULT true,
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT now(),
  "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT now(),
  "legacy_firestore_id" TEXT,
  CONSTRAINT "appointment_staff_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "appointment_staff_business_id_fkey" FOREIGN KEY ("business_id") REFERENCES "businesses"("id") ON DELETE CASCADE ON UPDATE NO ACTION
);
CREATE INDEX IF NOT EXISTS "idx_appointment_staff_business" ON "appointment_staff"("business_id");

CREATE TABLE IF NOT EXISTS "appointments" (
  "id" UUID NOT NULL DEFAULT uuid_generate_v4(),
  "business_id" UUID NOT NULL,
  "client_name" TEXT NOT NULL,
  "client_phone" TEXT NOT NULL DEFAULT '',
  "client_email" TEXT NOT NULL DEFAULT '',
  "service_id" UUID,
  "service_name" TEXT NOT NULL DEFAULT '',
  "service_price" DECIMAL(12,2) NOT NULL DEFAULT 0,
  "staff_id" UUID,
  "staff_name" TEXT NOT NULL DEFAULT '',
  "appointment_time" TIMESTAMPTZ(6) NOT NULL,
  "duration_minutes" INTEGER NOT NULL DEFAULT 60,
  "status" TEXT NOT NULL DEFAULT 'pending',
  "notes" TEXT,
  "amount_paid" DECIMAL(12,2),
  "payment_method" TEXT,
  "tip_amount" DECIMAL(12,2),
  "created_by" UUID,
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT now(),
  "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT now(),
  "legacy_firestore_id" TEXT,
  CONSTRAINT "appointments_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "appointments_business_id_fkey" FOREIGN KEY ("business_id") REFERENCES "businesses"("id") ON DELETE CASCADE ON UPDATE NO ACTION,
  CONSTRAINT "appointments_service_id_fkey" FOREIGN KEY ("service_id") REFERENCES "appointment_services"("id") ON DELETE SET NULL ON UPDATE NO ACTION,
  CONSTRAINT "appointments_staff_id_fkey" FOREIGN KEY ("staff_id") REFERENCES "appointment_staff"("id") ON DELETE SET NULL ON UPDATE NO ACTION
);
CREATE INDEX IF NOT EXISTS "idx_appointments_business_time" ON "appointments"("business_id", "appointment_time");
CREATE INDEX IF NOT EXISTS "idx_appointments_staff_time" ON "appointments"("staff_id", "appointment_time");
CREATE UNIQUE INDEX IF NOT EXISTS "idx_appointment_services_legacy_firestore_id" ON "appointment_services"("business_id", "legacy_firestore_id") WHERE "legacy_firestore_id" IS NOT NULL;
CREATE UNIQUE INDEX IF NOT EXISTS "idx_appointment_staff_legacy_firestore_id" ON "appointment_staff"("business_id", "legacy_firestore_id") WHERE "legacy_firestore_id" IS NOT NULL;
CREATE UNIQUE INDEX IF NOT EXISTS "idx_appointments_legacy_firestore_id" ON "appointments"("business_id", "legacy_firestore_id") WHERE "legacy_firestore_id" IS NOT NULL;
