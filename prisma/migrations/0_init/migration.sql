-- CreateSchema
CREATE SCHEMA IF NOT EXISTS "public";

-- CreateEnum
CREATE TYPE "AdministrativeSubscriptionTier" AS ENUM ('TIER_1', 'TIER_2', 'TIER_3', 'PREMIUM', 'ENTERPRISE');

-- CreateEnum
CREATE TYPE "SubscriptionPeriod" AS ENUM ('MONTH_3', 'MONTH_6', 'MONTH_12');

-- CreateEnum
CREATE TYPE "SubscriptionStatus" AS ENUM ('ACTIVE', 'EXPIRED', 'CANCELLED', 'PENDING');

-- CreateEnum
CREATE TYPE "ObligationType" AS ENUM ('STATIC', 'TRAILING');

-- CreateEnum
CREATE TYPE "TaskStatus" AS ENUM ('INPROGRESS', 'DONE');

-- CreateEnum
CREATE TYPE "ActivityAction" AS ENUM ('CREATE', 'READ', 'UPDATE', 'DELETE');

-- CreateTable
CREATE TABLE "admin_email_logs" (
    "id" UUID NOT NULL DEFAULT uuid_generate_v4(),
    "subject" TEXT NOT NULL,
    "body" TEXT,
    "recipients" JSONB NOT NULL DEFAULT '[]',
    "status" TEXT NOT NULL DEFAULT 'processing',
    "sent_count" INTEGER NOT NULL DEFAULT 0,
    "failed_count" INTEGER NOT NULL DEFAULT 0,
    "failed_recipients" JSONB NOT NULL DEFAULT '[]',
    "sent_by" UUID,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "completed_at" TIMESTAMPTZ(6),

    CONSTRAINT "admin_email_logs_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "admin_notifications" (
    "id" UUID NOT NULL DEFAULT uuid_generate_v4(),
    "type" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "message" TEXT,
    "data" JSONB DEFAULT '{}',
    "is_read" BOOLEAN DEFAULT false,
    "created_by" UUID,
    "created_at" TIMESTAMPTZ(6) DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "admin_notifications_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "admin_settings" (
    "id" TEXT NOT NULL DEFAULT 'admin_settings',
    "settings" JSONB DEFAULT '{}',
    "updated_by" UUID,
    "updated_at" TIMESTAMPTZ(6) DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "admin_settings_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "admin_work_items" (
    "id" UUID NOT NULL DEFAULT uuid_generate_v4(),
    "title" TEXT NOT NULL,
    "description" TEXT NOT NULL,
    "assigned_to" TEXT,
    "type" TEXT NOT NULL DEFAULT 'fix',
    "priority" TEXT DEFAULT 'normal',
    "status" TEXT DEFAULT 'pending',
    "due_date" TIMESTAMPTZ(6),
    "tooling_cost" DECIMAL(12,2),
    "created_by" UUID,
    "updated_by" UUID,
    "created_at" TIMESTAMPTZ(6) DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) DEFAULT CURRENT_TIMESTAMP,
    "assigned_to_worker_id" UUID,

    CONSTRAINT "admin_work_items_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "apartment_booking_payments" (
    "id" UUID NOT NULL DEFAULT uuid_generate_v4(),
    "business_id" UUID NOT NULL,
    "booking_id" UUID NOT NULL,
    "amount" DECIMAL(12,2) NOT NULL,
    "currency" TEXT NOT NULL DEFAULT 'NGN',
    "provider" TEXT,
    "transaction_id" TEXT,
    "processor_response" JSONB DEFAULT '{}',
    "status" TEXT NOT NULL DEFAULT 'completed',
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "apartment_booking_payments_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "apartment_bookings" (
    "id" UUID NOT NULL DEFAULT uuid_generate_v4(),
    "business_id" UUID NOT NULL,
    "unit_id" UUID,
    "apartment_id" UUID,
    "tenant_id" TEXT,
    "check_in_date" TIMESTAMPTZ(6) NOT NULL,
    "check_out_date" TIMESTAMPTZ(6) NOT NULL,
    "nights" INTEGER DEFAULT 0,
    "guests" INTEGER DEFAULT 1,
    "status" TEXT DEFAULT 'pending',
    "subtotal" DECIMAL(12,2) DEFAULT 0,
    "deposit_amount" DECIMAL(12,2) DEFAULT 0,
    "discount" DECIMAL(12,2) DEFAULT 0,
    "total" DECIMAL(12,2) DEFAULT 0,
    "currency" TEXT DEFAULT 'NGN',
    "payment_status" TEXT DEFAULT 'none',
    "payment_method" TEXT,
    "provider_transaction_id" TEXT,
    "paid_at" TIMESTAMPTZ(6),
    "policy_snapshot" JSONB DEFAULT '{}',
    "receipt_url" TEXT,
    "receipt_pdf_path" TEXT,
    "next_reminder_at" TIMESTAMPTZ(6),
    "reminder_sent_flags" JSONB DEFAULT '{}',
    "cancel_reason" TEXT,
    "created_at" TIMESTAMPTZ(6) DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "apartment_bookings_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "apartment_units" (
    "id" UUID NOT NULL DEFAULT uuid_generate_v4(),
    "business_id" UUID NOT NULL,
    "apartment_id" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "capacity" INTEGER DEFAULT 1,
    "price_per_night" DECIMAL(12,2) DEFAULT 0,
    "available_from" TIMESTAMPTZ(6),
    "available_to" TIMESTAMPTZ(6),
    "photos" JSONB DEFAULT '[]',
    "active" BOOLEAN DEFAULT true,
    "created_at" TIMESTAMPTZ(6) DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "apartment_units_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "apartments" (
    "id" UUID NOT NULL DEFAULT uuid_generate_v4(),
    "business_id" UUID NOT NULL,
    "title" TEXT NOT NULL,
    "description" TEXT DEFAULT '',
    "owner_id" UUID,
    "address" TEXT DEFAULT '',
    "photos" JSONB DEFAULT '[]',
    "amenities" JSONB DEFAULT '[]',
    "default_cancellation_policy_id" TEXT,
    "created_at" TIMESTAMPTZ(6) DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "apartments_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "app_marketers" (
    "id" UUID NOT NULL DEFAULT uuid_generate_v4(),
    "name" TEXT,
    "email" TEXT,
    "phone" TEXT,
    "is_active" BOOLEAN DEFAULT true,
    "created_at" TIMESTAMPTZ(6) DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "app_marketers_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "attendance" (
    "id" UUID NOT NULL DEFAULT uuid_generate_v4(),
    "worker_id" UUID,
    "business_id" UUID,
    "device_sn" TEXT,
    "user_id_on_device" TEXT,
    "timestamp" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "status" TEXT,
    "verify_mode" TEXT,
    "created_at" TIMESTAMPTZ(6) DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "attendance_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "bakery_resupplies" (
    "id" UUID NOT NULL DEFAULT uuid_generate_v4(),
    "business_id" UUID NOT NULL,
    "inventory_id" UUID NOT NULL,
    "inventory_name" TEXT,
    "quantity" DECIMAL(12,2) NOT NULL DEFAULT 0,
    "unit" TEXT,
    "baker_id" UUID,
    "baker_name" TEXT,
    "notes" TEXT,
    "performed_by_id" UUID,
    "performed_by_name" TEXT,
    "expected_production_amount" DECIMAL(12,2) NOT NULL DEFAULT 0,
    "actual_production_amount" DECIMAL(12,2) NOT NULL DEFAULT 0,
    "production_unit" TEXT,
    "production_item_name" TEXT,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "legacy_firestore_id" TEXT,

    CONSTRAINT "bakery_resupplies_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "bar_invoices" (
    "id" UUID NOT NULL DEFAULT uuid_generate_v4(),
    "business_id" UUID NOT NULL,
    "invoice_number" TEXT NOT NULL,
    "invoice_type" TEXT NOT NULL DEFAULT 'invoice',
    "status" TEXT NOT NULL DEFAULT 'open',
    "customer_id" UUID,
    "customer_name" TEXT,
    "customer_phone" TEXT,
    "customer_email" TEXT,
    "table_label" TEXT,
    "notes" TEXT,
    "lines" JSONB NOT NULL DEFAULT '[]',
    "subtotal" DECIMAL(12,2) NOT NULL DEFAULT 0,
    "tax" DECIMAL(12,2) NOT NULL DEFAULT 0,
    "discount" DECIMAL(12,2) NOT NULL DEFAULT 0,
    "total" DECIMAL(12,2) NOT NULL DEFAULT 0,
    "converted_at" TIMESTAMPTZ(6),
    "linked_sale_id" UUID,
    "payment_method" TEXT,
    "worker_id" UUID,
    "worker_name" TEXT,
    "store_id" UUID,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "bar_invoices_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "bar_tables" (
    "id" UUID NOT NULL DEFAULT uuid_generate_v4(),
    "business_id" UUID NOT NULL,
    "label" TEXT NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "bar_tables_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "business_members" (
    "id" UUID NOT NULL DEFAULT uuid_generate_v4(),
    "user_id" UUID NOT NULL,
    "business_id" UUID NOT NULL,
    "role" TEXT NOT NULL DEFAULT 'staff',
    "store_id" UUID,
    "is_owner" BOOLEAN DEFAULT false,
    "is_active" BOOLEAN DEFAULT true,
    "permissions" JSONB DEFAULT '{}',
    "created_at" TIMESTAMPTZ(6) DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "business_members_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "businesses" (
    "id" UUID NOT NULL DEFAULT uuid_generate_v4(),
    "name" TEXT NOT NULL DEFAULT '',
    "business_type" TEXT,
    "owner_id" UUID,
    "created_at" TIMESTAMPTZ(6) DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) DEFAULT CURRENT_TIMESTAMP,
    "address" TEXT,
    "phone" TEXT,
    "email" TEXT,
    "owner_name" TEXT,
    "currency" TEXT DEFAULT 'NGN',
    "logo_url" TEXT,
    "store_ids" UUID[] DEFAULT ARRAY[]::UUID[],
    "is_active" BOOLEAN DEFAULT true,
    "last_sku_number" INTEGER DEFAULT 0,
    "business_class" TEXT DEFAULT 'tier1',
    "max_workers" INTEGER,
    "features" JSONB DEFAULT '{}',
    "subscription_tier" TEXT DEFAULT 'free',
    "subscription_plan" TEXT DEFAULT 'free',
    "subscription_start_date" TIMESTAMPTZ(6),
    "subscription_end_date" TIMESTAMPTZ(6),
    "is_subscription_active" BOOLEAN DEFAULT false,
    "is_restricted" BOOLEAN DEFAULT false,
    "restriction_status" TEXT DEFAULT 'active',
    "restriction_reason" TEXT,
    "restricted_at" TIMESTAMPTZ(6),
    "restricted_by" UUID,
    "restriction_lifted_at" TIMESTAMPTZ(6),
    "legacy_firestore_id" TEXT,
    "is_deleted" BOOLEAN NOT NULL DEFAULT false,
    "deleted_at" TIMESTAMPTZ(6),
    "deleted_by_id" UUID,
    "deleted_by_type" TEXT,
    "recovery_deadline_at" TIMESTAMPTZ(6),
    "deletion_reason" TEXT,
    "subscription_family" TEXT,
    "subscription_business_type" TEXT,
    "subscription_amount" DECIMAL(12,2),
    "subscription_receipt_url" TEXT,
    "subscription_status" TEXT,
    "subscription_review_status" TEXT,
    "subscription_synced_at" TIMESTAMPTZ(6),
    "settings" JSONB DEFAULT '{}',

    CONSTRAINT "businesses_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "company_expenses" (
    "id" UUID NOT NULL DEFAULT uuid_generate_v4(),
    "title" TEXT NOT NULL,
    "amount" DECIMAL(12,2) NOT NULL DEFAULT 0,
    "category" TEXT,
    "description" TEXT,
    "expense_date" TIMESTAMPTZ(6) DEFAULT CURRENT_TIMESTAMP,
    "receipt_url" TEXT,
    "created_by" UUID,
    "created_at" TIMESTAMPTZ(6) DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "company_expenses_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "customers" (
    "id" UUID NOT NULL DEFAULT uuid_generate_v4(),
    "business_id" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "email" TEXT,
    "phone" TEXT,
    "address" TEXT,
    "city" TEXT,
    "state" TEXT,
    "loyalty_points" INTEGER DEFAULT 0,
    "total_purchases" DECIMAL(12,2) DEFAULT 0,
    "total_spent" DECIMAL(12,2) DEFAULT 0,
    "is_active" BOOLEAN DEFAULT true,
    "created_at" TIMESTAMPTZ(6) DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) DEFAULT CURRENT_TIMESTAMP,
    "legacy_firestore_id" TEXT,
    "total_transactions" INTEGER NOT NULL DEFAULT 0,
    "average_order_value" DECIMAL(12,2) NOT NULL DEFAULT 0,
    "first_purchase_date" TIMESTAMPTZ(6),
    "last_purchase_date" TIMESTAMPTZ(6),
    "notes" TEXT,
    "metadata" JSONB NOT NULL DEFAULT '{}',

    CONSTRAINT "customers_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "device_tokens" (
    "device_id" VARCHAR(255) NOT NULL,
    "user_id" UUID NOT NULL,
    "platform" VARCHAR(50) DEFAULT 'mobile',
    "device_name" VARCHAR(255),
    "last_seen" TIMESTAMPTZ(6) DEFAULT CURRENT_TIMESTAMP,
    "created_at" TIMESTAMPTZ(6) DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "device_tokens_pkey" PRIMARY KEY ("device_id")
);

-- CreateTable
CREATE TABLE "devices" (
    "id" UUID NOT NULL DEFAULT uuid_generate_v4(),
    "serial_number" TEXT NOT NULL,
    "business_id" UUID,
    "name" TEXT,
    "last_seen" TIMESTAMPTZ(6),
    "created_at" TIMESTAMPTZ(6) DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "devices_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "distributor_sales" (
    "id" UUID NOT NULL DEFAULT uuid_generate_v4(),
    "business_id" UUID NOT NULL,
    "sale_id" UUID,
    "distributor_id" UUID NOT NULL,
    "distributor_name" TEXT,
    "product_id" UUID,
    "product_name" TEXT,
    "quantity" DECIMAL(12,2) NOT NULL,
    "unit_price" DECIMAL(12,2) NOT NULL,
    "discount_percent" DECIMAL(5,2) NOT NULL DEFAULT 0,
    "discounted_unit_price" DECIMAL(12,2) NOT NULL,
    "total_amount" DECIMAL(12,2) NOT NULL,
    "sales_rep_id" UUID,
    "sales_rep_name" TEXT,
    "notes" TEXT,
    "status" TEXT NOT NULL DEFAULT 'completed',
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "legacy_firestore_id" TEXT,

    CONSTRAINT "distributor_sales_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "distributors" (
    "id" UUID NOT NULL DEFAULT uuid_generate_v4(),
    "business_id" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "contact_person" TEXT,
    "phone" TEXT,
    "email" TEXT,
    "address" TEXT,
    "is_active" BOOLEAN DEFAULT true,
    "created_at" TIMESTAMPTZ(6) DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) DEFAULT CURRENT_TIMESTAMP,
    "legacy_firestore_id" TEXT,
    "notes" TEXT,

    CONSTRAINT "distributors_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "drink_orders" (
    "id" UUID NOT NULL DEFAULT uuid_generate_v4(),
    "business_id" UUID NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'pending',
    "lines" JSONB NOT NULL DEFAULT '[]',
    "total" DECIMAL(12,2) NOT NULL DEFAULT 0,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "drink_orders_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "expenses" (
    "id" UUID NOT NULL DEFAULT uuid_generate_v4(),
    "business_id" UUID NOT NULL,
    "category" TEXT NOT NULL,
    "amount" DECIMAL(12,2) NOT NULL,
    "description" TEXT,
    "paid_by" TEXT,
    "receipt_url" TEXT,
    "created_by" UUID,
    "created_at" TIMESTAMPTZ(6) DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) DEFAULT CURRENT_TIMESTAMP,
    "legacy_firestore_id" TEXT,
    "payment_method" TEXT,

    CONSTRAINT "expenses_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "hotel_folio_charges" (
    "id" UUID NOT NULL DEFAULT uuid_generate_v4(),
    "business_id" UUID NOT NULL,
    "reservation_id" UUID NOT NULL,
    "room_id" UUID,
    "room_number" TEXT,
    "description" TEXT NOT NULL,
    "category" TEXT NOT NULL DEFAULT 'extra',
    "amount" DECIMAL(12,2) NOT NULL DEFAULT 0,
    "source" TEXT NOT NULL DEFAULT 'manual',
    "source_order_id" UUID,
    "created_by_id" UUID,
    "created_by_name" TEXT,
    "metadata" JSONB NOT NULL DEFAULT '{}',
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "hotel_folio_charges_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "hotel_guests" (
    "id" UUID NOT NULL DEFAULT uuid_generate_v4(),
    "business_id" UUID NOT NULL,
    "guest_key" TEXT NOT NULL,
    "guest_name" TEXT,
    "guest_email" TEXT,
    "guest_phone" TEXT,
    "guest_address" TEXT,
    "guest_nationality" TEXT,
    "guest_id_type" TEXT,
    "guest_id_number" TEXT,
    "next_of_kin_name" TEXT,
    "next_of_kin_phone" TEXT,
    "next_of_kin_relationship" TEXT,
    "booking_source" TEXT,
    "company_name" TEXT,
    "vehicle_plate_number" TEXT,
    "reservation_count" INTEGER NOT NULL DEFAULT 0,
    "checked_in_count" INTEGER NOT NULL DEFAULT 0,
    "total_spend" DECIMAL(12,2) NOT NULL DEFAULT 0,
    "guest_tier" TEXT,
    "tier_discount_rate" DECIMAL(4,3),
    "active_reservation_id" UUID,
    "current_room_id" UUID,
    "current_room_number" TEXT,
    "last_check_in" TIMESTAMPTZ(6),
    "last_check_out" TIMESTAMPTZ(6),
    "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "hotel_guests_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "hotel_reservations" (
    "id" UUID NOT NULL DEFAULT uuid_generate_v4(),
    "business_id" UUID NOT NULL,
    "room_id" UUID,
    "room_number" TEXT,
    "guest_name" TEXT NOT NULL,
    "guest_email" TEXT,
    "guest_phone" TEXT,
    "guest_address" TEXT,
    "guest_nationality" TEXT,
    "guest_id_type" TEXT,
    "guest_id_number" TEXT,
    "next_of_kin_name" TEXT,
    "next_of_kin_phone" TEXT,
    "next_of_kin_relationship" TEXT,
    "booking_source" TEXT NOT NULL DEFAULT 'walk-in',
    "company_name" TEXT,
    "vehicle_plate_number" TEXT,
    "vehicle_make" TEXT,
    "vehicle_model" TEXT,
    "vehicle_color" TEXT,
    "check_in" TIMESTAMPTZ(6) NOT NULL,
    "check_out" TIMESTAMPTZ(6) NOT NULL,
    "adults" INTEGER NOT NULL DEFAULT 1,
    "children" INTEGER NOT NULL DEFAULT 0,
    "status" TEXT NOT NULL DEFAULT 'confirmed',
    "total_price" DECIMAL(12,2) NOT NULL DEFAULT 0,
    "special_requests" JSONB NOT NULL DEFAULT '[]',
    "payment_status" TEXT NOT NULL DEFAULT 'unpaid',
    "cancel_reason" TEXT,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "guest_sex" TEXT,
    "occupant_count" INTEGER NOT NULL DEFAULT 1,
    "vehicle_year" TEXT,
    "payment_method" TEXT NOT NULL DEFAULT 'cash',
    "mixed_payment_note" TEXT,
    "stay_duration_type" TEXT NOT NULL DEFAULT 'full_day',
    "estimated_arrival_at" TIMESTAMPTZ(6),

    CONSTRAINT "hotel_reservations_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "hotel_rooms" (
    "id" UUID NOT NULL DEFAULT uuid_generate_v4(),
    "business_id" UUID NOT NULL,
    "number" TEXT NOT NULL,
    "type" TEXT NOT NULL DEFAULT 'single',
    "capacity" INTEGER NOT NULL DEFAULT 1,
    "price_per_night" DECIMAL(12,2) NOT NULL DEFAULT 0,
    "status" TEXT NOT NULL DEFAULT 'available',
    "emoji" TEXT,
    "amenities" JSONB NOT NULL DEFAULT '[]',
    "images" JSONB NOT NULL DEFAULT '[]',
    "price_intervals" JSONB NOT NULL DEFAULT '[]',
    "floor" INTEGER NOT NULL DEFAULT 1,
    "rating" DECIMAL(3,2) NOT NULL DEFAULT 4.5,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "half_day_price" DECIMAL(12,2) NOT NULL DEFAULT 0,
    "size" TEXT,
    "bed_size" TEXT,
    "extra_details" JSONB NOT NULL DEFAULT '{}',
    "half_day_hours" INTEGER NOT NULL DEFAULT 12,
    "full_day_checkout_time" TEXT NOT NULL DEFAULT '12:00',

    CONSTRAINT "hotel_rooms_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "hotel_service_orders" (
    "id" UUID NOT NULL DEFAULT uuid_generate_v4(),
    "business_id" UUID NOT NULL,
    "room_id" UUID,
    "reservation_id" UUID,
    "service_name" TEXT NOT NULL,
    "description" TEXT,
    "requested_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "completed_at" TIMESTAMPTZ(6),
    "status" TEXT NOT NULL DEFAULT 'pending',
    "priority" TEXT NOT NULL DEFAULT 'medium',
    "charge_amount" DECIMAL(12,2),
    "source" TEXT NOT NULL DEFAULT 'hotel_service',
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "hotel_service_orders_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "inventory" (
    "id" UUID NOT NULL DEFAULT uuid_generate_v4(),
    "business_id" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "sku" TEXT,
    "barcode" TEXT,
    "category" TEXT,
    "description" TEXT,
    "unit_price" DECIMAL(12,2) NOT NULL DEFAULT 0,
    "cost_price" DECIMAL(12,2) DEFAULT 0,
    "quantity" DECIMAL(12,2) NOT NULL DEFAULT 0,
    "min_stock_level" DECIMAL(12,2) DEFAULT 0,
    "unit" TEXT DEFAULT 'pcs',
    "expiry_date" TIMESTAMPTZ(6),
    "store_id" UUID,
    "is_active" BOOLEAN DEFAULT true,
    "created_at" TIMESTAMPTZ(6) DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) DEFAULT CURRENT_TIMESTAMP,
    "legacy_firestore_id" TEXT,
    "metadata" JSONB NOT NULL DEFAULT '{}',

    CONSTRAINT "inventory_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "inventory_alert_acks" (
    "id" UUID NOT NULL DEFAULT uuid_generate_v4(),
    "business_id" UUID NOT NULL,
    "product_id" UUID NOT NULL,
    "severity" TEXT NOT NULL,
    "acknowledged_by" UUID,
    "acknowledged_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "inventory_alert_acks_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "inventory_batches" (
    "id" UUID NOT NULL DEFAULT uuid_generate_v4(),
    "business_id" UUID NOT NULL,
    "inventory_id" UUID NOT NULL,
    "procurement_id" UUID NOT NULL,
    "batch_label" TEXT,
    "quantity" DECIMAL(14,3) NOT NULL DEFAULT 0,
    "remaining_quantity" DECIMAL(14,3) NOT NULL DEFAULT 0,
    "unit" TEXT,
    "cost" DECIMAL(12,2) NOT NULL DEFAULT 0,
    "total" DECIMAL(12,2) NOT NULL DEFAULT 0,
    "purchase_quantity" DECIMAL(14,3),
    "purchase_unit" TEXT,
    "purchase_unit_cost" DECIMAL(12,2),
    "expiry_date" TIMESTAMPTZ(6),
    "supplier_name" TEXT,
    "invoice_ref" TEXT,
    "reference_image_url" TEXT,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "inventory_batches_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "inventory_history" (
    "id" UUID NOT NULL DEFAULT uuid_generate_v4(),
    "business_id" UUID NOT NULL,
    "inventory_id" UUID NOT NULL,
    "change_type" TEXT NOT NULL DEFAULT 'adjustment',
    "quantity_change" DECIMAL(12,2),
    "quantity_after" DECIMAL(12,2),
    "notes" TEXT,
    "performed_by_id" UUID,
    "performed_by_name" TEXT,
    "metadata" JSONB NOT NULL DEFAULT '{}',
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "legacy_firestore_id" TEXT,

    CONSTRAINT "inventory_history_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "invoices" (
    "id" UUID NOT NULL DEFAULT uuid_generate_v4(),
    "business_id" UUID NOT NULL,
    "invoice_number" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'draft',
    "source" TEXT,
    "customer_id" UUID,
    "customer_name" TEXT,
    "customer_email" TEXT,
    "customer_phone" TEXT,
    "items" JSONB NOT NULL DEFAULT '[]',
    "subtotal" DECIMAL(12,2) NOT NULL DEFAULT 0,
    "tax" DECIMAL(12,2) NOT NULL DEFAULT 0,
    "discount" DECIMAL(12,2) NOT NULL DEFAULT 0,
    "total" DECIMAL(12,2) NOT NULL DEFAULT 0,
    "created_by" UUID,
    "created_by_name" TEXT,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "legacy_firestore_id" TEXT,

    CONSTRAINT "invoices_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "managecare_workers" (
    "id" UUID NOT NULL DEFAULT uuid_generate_v4(),
    "name" TEXT NOT NULL,
    "email" TEXT,
    "phone" TEXT,
    "role" TEXT NOT NULL DEFAULT 'Customer Support',
    "role_key" TEXT,
    "is_active" BOOLEAN DEFAULT true,
    "created_by" UUID,
    "updated_by" UUID,
    "created_at" TIMESTAMPTZ(6) DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) DEFAULT CURRENT_TIMESTAMP,
    "password_hash" TEXT,

    CONSTRAINT "managecare_workers_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "notifications" (
    "id" BIGSERIAL NOT NULL,
    "user_id" UUID NOT NULL,
    "business_id" UUID,
    "title" VARCHAR(255) NOT NULL,
    "body" TEXT NOT NULL,
    "type" VARCHAR(50) DEFAULT 'general',
    "data" JSONB,
    "is_read" BOOLEAN DEFAULT false,
    "read_at" TIMESTAMPTZ(6),
    "created_at" TIMESTAMPTZ(6) DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "notifications_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "password_reset_tokens" (
    "token" TEXT NOT NULL,
    "user_id" UUID NOT NULL,
    "expires_at" TIMESTAMPTZ(6) NOT NULL,
    "used_at" TIMESTAMPTZ(6),
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "password_reset_tokens_pkey" PRIMARY KEY ("token")
);

-- CreateTable
CREATE TABLE "payment_transactions" (
    "id" UUID NOT NULL DEFAULT uuid_generate_v4(),
    "business_id" UUID,
    "business_name" TEXT,
    "transaction_id" TEXT,
    "amount" DECIMAL(12,2) DEFAULT 0,
    "currency" TEXT DEFAULT 'NGN',
    "email" TEXT,
    "method" TEXT,
    "status" TEXT DEFAULT 'pending',
    "business_category" TEXT,
    "business_tier" TEXT,
    "marketer_revenue" DECIMAL(12,2) DEFAULT 0,
    "marketer_commission" DECIMAL(12,2) DEFAULT 0,
    "processor_response" JSONB DEFAULT '{}',
    "created_at" TIMESTAMPTZ(6) DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "payment_transactions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "petroleum_admin_cash_submissions" (
    "id" UUID NOT NULL DEFAULT uuid_generate_v4(),
    "business_id" UUID NOT NULL,
    "submitted_by" UUID,
    "submitted_by_name" TEXT,
    "receiver_name" TEXT NOT NULL,
    "amount" DECIMAL(12,2) NOT NULL DEFAULT 0,
    "balance_cash_at_hand" DECIMAL(12,2) NOT NULL DEFAULT 0,
    "submission_date" DATE NOT NULL DEFAULT CURRENT_DATE,
    "submission_time" TIME(6) NOT NULL DEFAULT CURRENT_TIME,
    "note" TEXT,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "petroleum_admin_cash_submissions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "petroleum_bank_deposits" (
    "id" UUID NOT NULL DEFAULT uuid_generate_v4(),
    "business_id" UUID NOT NULL,
    "depositor_name" TEXT NOT NULL,
    "deposit_date" DATE NOT NULL DEFAULT CURRENT_DATE,
    "deposit_time" TIME(6) NOT NULL DEFAULT CURRENT_TIME,
    "amount" DECIMAL(12,2) NOT NULL DEFAULT 0,
    "bank_name" TEXT NOT NULL,
    "account_number" TEXT,
    "account_name" TEXT,
    "receipt_url" TEXT,
    "recorded_by" UUID,
    "recorded_by_name" TEXT,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "deposited_cash_entry" DECIMAL(12,2) NOT NULL DEFAULT 0,
    "balance_cash_at_hand" DECIMAL(12,2) NOT NULL DEFAULT 0,
    "submitted_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "petroleum_bank_deposits_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "petroleum_cash_entries" (
    "id" UUID NOT NULL DEFAULT uuid_generate_v4(),
    "business_id" UUID NOT NULL,
    "source_type" TEXT NOT NULL,
    "upload_id" UUID,
    "sale_id" UUID,
    "worker_id" UUID,
    "worker_name" TEXT,
    "pump_id" UUID,
    "pump_number" TEXT,
    "product_name" TEXT,
    "cash_amount" DECIMAL(12,2) NOT NULL DEFAULT 0,
    "pos_amount" DECIMAL(12,2) NOT NULL DEFAULT 0,
    "total_amount" DECIMAL(12,2) NOT NULL DEFAULT 0,
    "cash_breakdown" JSONB NOT NULL DEFAULT '[]',
    "entry_date" DATE NOT NULL DEFAULT CURRENT_DATE,
    "entry_time" TIME(6) NOT NULL DEFAULT CURRENT_TIME,
    "note" TEXT,
    "created_by" UUID,
    "created_by_name" TEXT,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "petroleum_cash_entries_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "petroleum_cash_total_correction_log" (
    "id" UUID NOT NULL DEFAULT uuid_generate_v4(),
    "business_id" UUID NOT NULL,
    "cash_income_before" DECIMAL(12,2) NOT NULL,
    "cash_income_after" DECIMAL(12,2) NOT NULL,
    "pos_income_before" DECIMAL(12,2) NOT NULL,
    "pos_income_after" DECIMAL(12,2) NOT NULL,
    "total_bank_deposits_before" DECIMAL(12,2) NOT NULL,
    "total_bank_deposits_after" DECIMAL(12,2) NOT NULL,
    "total_admin_submissions_before" DECIMAL(12,2) NOT NULL,
    "total_admin_submissions_after" DECIMAL(12,2) NOT NULL,
    "balance_cash_at_hand_before" DECIMAL(12,2) NOT NULL,
    "balance_cash_at_hand_after" DECIMAL(12,2) NOT NULL,
    "note" TEXT,
    "corrected_by" UUID,
    "corrected_by_name" TEXT,
    "corrected_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "petroleum_cash_total_correction_log_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "petroleum_cash_total_corrections" (
    "id" UUID NOT NULL DEFAULT uuid_generate_v4(),
    "business_id" UUID NOT NULL,
    "cash_income" DECIMAL(12,2),
    "pos_income" DECIMAL(12,2),
    "total_bank_deposits" DECIMAL(12,2),
    "total_admin_submissions" DECIMAL(12,2),
    "balance_cash_at_hand" DECIMAL(12,2),
    "note" TEXT,
    "corrected_by" UUID,
    "corrected_by_name" TEXT,
    "corrected_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "base_cash_income" DECIMAL(12,2) NOT NULL DEFAULT 0,
    "base_pos_income" DECIMAL(12,2) NOT NULL DEFAULT 0,
    "base_total_bank_deposits" DECIMAL(12,2) NOT NULL DEFAULT 0,
    "base_total_admin_submissions" DECIMAL(12,2) NOT NULL DEFAULT 0,

    CONSTRAINT "petroleum_cash_total_corrections_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "pharmacy_audit_log" (
    "id" UUID NOT NULL DEFAULT uuid_generate_v4(),
    "business_id" UUID,
    "action" TEXT,
    "actor_id" TEXT,
    "details" JSONB NOT NULL DEFAULT '{}',
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "pharmacy_audit_log_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "pharmacy_patients" (
    "id" UUID NOT NULL DEFAULT uuid_generate_v4(),
    "business_id" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "phone" TEXT,
    "email" TEXT,
    "address" TEXT,
    "date_of_birth" TIMESTAMPTZ(6),
    "allergies" TEXT,
    "blood_type" TEXT,
    "additional_notes" TEXT,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "pharmacy_patients_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "pharmacy_prescriptions" (
    "id" UUID NOT NULL DEFAULT uuid_generate_v4(),
    "business_id" UUID NOT NULL,
    "patient_id" UUID,
    "patient_name" TEXT,
    "items" JSONB NOT NULL DEFAULT '[]',
    "status" TEXT NOT NULL DEFAULT 'pending',
    "prescriber_id" TEXT,
    "prescriber_name" TEXT,
    "notes" TEXT,
    "attachment_reference" TEXT,
    "attachment_required" BOOLEAN NOT NULL DEFAULT false,
    "patient_date_of_birth" TIMESTAMPTZ(6),
    "issued_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "pharmacy_prescriptions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "pharmacy_treatments" (
    "id" UUID NOT NULL DEFAULT uuid_generate_v4(),
    "business_id" UUID NOT NULL,
    "patient_id" UUID,
    "name" TEXT NOT NULL,
    "drug_name" TEXT,
    "dosage" TEXT,
    "frequency_per_day" INTEGER NOT NULL DEFAULT 1,
    "duration_days" INTEGER NOT NULL DEFAULT 1,
    "start_date" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "end_date" TIMESTAMPTZ(6),
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "administered_log" JSONB NOT NULL DEFAULT '[]',
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "pharmacy_treatments_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "procurements" (
    "id" UUID NOT NULL DEFAULT uuid_generate_v4(),
    "business_id" UUID NOT NULL,
    "supplier_name" TEXT,
    "total_amount" DECIMAL(12,2) NOT NULL,
    "status" TEXT DEFAULT 'pending',
    "notes" TEXT,
    "created_by" UUID,
    "created_at" TIMESTAMPTZ(6) DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) DEFAULT CURRENT_TIMESTAMP,
    "legacy_firestore_id" TEXT,
    "items" JSONB NOT NULL DEFAULT '[]',
    "total_quantity" DECIMAL(14,3) NOT NULL DEFAULT 0,
    "items_count" INTEGER NOT NULL DEFAULT 0,
    "invoice_ref" TEXT,
    "reference_image_url" TEXT,
    "store_id" UUID,
    "store_name" TEXT,
    "source_type" TEXT,
    "created_by_name" TEXT,
    "created_by_email" TEXT,
    "baker_id" TEXT,
    "baker_name" TEXT,
    "sales_rep_id" TEXT,
    "sales_rep_name" TEXT,

    CONSTRAINT "procurements_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "profiles" (
    "id" UUID NOT NULL DEFAULT uuid_generate_v4(),
    "email" TEXT,
    "full_name" TEXT,
    "created_at" TIMESTAMPTZ(6) DEFAULT CURRENT_TIMESTAMP,
    "pin" TEXT,
    "current_business_id" UUID,
    "phone_number" TEXT,
    "photo_url" TEXT,
    "password_hash" TEXT,
    "is_active" BOOLEAN DEFAULT true,
    "is_deleted" BOOLEAN DEFAULT false,
    "deleted_at" TIMESTAMPTZ(6),
    "deletion_reason" TEXT,
    "updated_at" TIMESTAMPTZ(6) DEFAULT CURRENT_TIMESTAMP,
    "legacy_firestore_id" TEXT,
    "recovery_deadline_at" TIMESTAMPTZ(6),
    "deleted_by_id" UUID,
    "deleted_by_type" TEXT,
    "subscription_business_id" UUID,
    "subscription_plan" TEXT,
    "subscription_tier" TEXT,
    "subscription_family" TEXT,
    "subscription_business_type" TEXT,
    "has_active_subscription" BOOLEAN DEFAULT false,
    "subscription_status" TEXT,
    "subscription_start_date" TIMESTAMPTZ(6),
    "subscription_end_date" TIMESTAMPTZ(6),
    "subscription_payment_required" BOOLEAN DEFAULT true,
    "subscription_receipt_url" TEXT,
    "subscription_amount" DECIMAL(12,2),
    "subscription_activated_at" TIMESTAMPTZ(6),

    CONSTRAINT "profiles_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "pump_daily_uploads" (
    "id" UUID NOT NULL DEFAULT uuid_generate_v4(),
    "business_id" UUID NOT NULL,
    "pump_id" UUID,
    "pump_number" TEXT,
    "product_id" UUID,
    "product_name" TEXT,
    "product_unit" TEXT,
    "product_price" DECIMAL(12,2) NOT NULL DEFAULT 0,
    "worker_id" UUID,
    "worker_name" TEXT,
    "upload_fingerprint" TEXT,
    "sale_id" UUID,
    "opening_volume" DECIMAL(14,3) NOT NULL DEFAULT 0,
    "closing_volume" DECIMAL(14,3) NOT NULL DEFAULT 0,
    "digital_volume" DECIMAL(14,3) NOT NULL DEFAULT 0,
    "volume_difference" DECIMAL(14,3) NOT NULL DEFAULT 0,
    "analog_opening_volume" DECIMAL(14,3) NOT NULL DEFAULT 0,
    "analog_closing_volume" DECIMAL(14,3) NOT NULL DEFAULT 0,
    "sold_volume" DECIMAL(14,3) NOT NULL DEFAULT 0,
    "cash_derived_volume" DECIMAL(14,3) NOT NULL DEFAULT 0,
    "previous_analog_closing_volume" DECIMAL(14,3),
    "previous_shift_closing_cash" DECIMAL(12,2),
    "previous_closing_volume" DECIMAL(14,3),
    "expected_amount" DECIMAL(12,2) NOT NULL DEFAULT 0,
    "shift_opening_cash" DECIMAL(12,2) NOT NULL DEFAULT 0,
    "shift_close_cash" DECIMAL(12,2) NOT NULL DEFAULT 0,
    "shift_cash_difference" DECIMAL(12,2) NOT NULL DEFAULT 0,
    "today_pump_cash" DECIMAL(12,2) NOT NULL DEFAULT 0,
    "cash_amount" DECIMAL(12,2) NOT NULL DEFAULT 0,
    "cash_breakdown" JSONB NOT NULL DEFAULT '[]',
    "pos_amount" DECIMAL(12,2) NOT NULL DEFAULT 0,
    "total_paid" DECIMAL(12,2) NOT NULL DEFAULT 0,
    "discrepancy_notes" JSONB NOT NULL DEFAULT '[]',
    "discrepancy_summary" TEXT,
    "shift_opening_cash_photo_url" TEXT,
    "shift_close_cash_photo_url" TEXT,
    "opening_photo_url" TEXT,
    "closing_photo_url" TEXT,
    "is_disputed" BOOLEAN NOT NULL DEFAULT false,
    "disputed_at" TIMESTAMPTZ(6),
    "disputed_by" UUID,
    "disputed_by_name" TEXT,
    "dispute_reason" TEXT,
    "dispute_resolved_at" TIMESTAMPTZ(6),
    "dispute_resolved_by" UUID,
    "dispute_resolved_by_name" TEXT,
    "category" TEXT NOT NULL DEFAULT 'pump_daily_upload',
    "uploaded_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "legacy_firestore_id" TEXT,
    "status" TEXT NOT NULL DEFAULT 'pending_review',
    "submitted_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "submitted_by" UUID,
    "submitted_by_name" TEXT,
    "reviewed_at" TIMESTAMPTZ(6),
    "reviewed_by" UUID,
    "reviewed_by_name" TEXT,
    "review_note" TEXT,
    "decline_reason" TEXT,
    "approved_sale_id" UUID,
    "approved_stock_deduction_applied" BOOLEAN NOT NULL DEFAULT false,
    "resubmitted_from_upload_id" UUID,

    CONSTRAINT "pump_daily_uploads_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "pump_upload_adjustments" (
    "id" UUID NOT NULL DEFAULT uuid_generate_v4(),
    "business_id" UUID NOT NULL,
    "upload_id" UUID NOT NULL,
    "pump_id" UUID,
    "pump_number" TEXT,
    "product_name" TEXT,
    "uploaded_at" TIMESTAMPTZ(6),
    "action" TEXT NOT NULL,
    "changes" JSONB NOT NULL DEFAULT '[]',
    "note" TEXT,
    "adjusted_by" UUID,
    "adjusted_by_name" TEXT,
    "adjusted_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "legacy_firestore_id" TEXT,

    CONSTRAINT "pump_upload_adjustments_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "pumps" (
    "id" UUID NOT NULL DEFAULT uuid_generate_v4(),
    "business_id" UUID NOT NULL,
    "pump_number" TEXT NOT NULL,
    "product_id" UUID,
    "product_name" TEXT,
    "product_unit" TEXT,
    "product_price" DECIMAL(12,2) NOT NULL DEFAULT 0,
    "model" TEXT,
    "serial_number" TEXT,
    "manufacturer" TEXT,
    "manufacture_year" TEXT,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "legacy_firestore_id" TEXT,

    CONSTRAINT "pumps_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "realtime_subscriptions" (
    "id" UUID NOT NULL DEFAULT uuid_generate_v4(),
    "user_id" UUID,
    "business_id" UUID,
    "socket_id" TEXT,
    "rooms" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "connected_at" TIMESTAMPTZ(6) DEFAULT CURRENT_TIMESTAMP,
    "disconnected_at" TIMESTAMPTZ(6),
    "is_active" BOOLEAN DEFAULT true,

    CONSTRAINT "realtime_subscriptions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "refresh_tokens" (
    "token" TEXT NOT NULL,
    "user_id" UUID NOT NULL,
    "expires_at" TIMESTAMPTZ(6) NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "refresh_tokens_pkey" PRIMARY KEY ("token")
);

-- CreateTable
CREATE TABLE "reorders" (
    "id" UUID NOT NULL DEFAULT uuid_generate_v4(),
    "business_id" UUID NOT NULL,
    "product_id" UUID NOT NULL,
    "product_name" TEXT NOT NULL,
    "quantity" INTEGER NOT NULL DEFAULT 0,
    "status" TEXT NOT NULL DEFAULT 'pending',
    "source" TEXT NOT NULL DEFAULT 'alert',
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "reorders_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "restaurant_menu_items" (
    "id" UUID NOT NULL DEFAULT uuid_generate_v4(),
    "business_id" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "category" TEXT NOT NULL DEFAULT 'Menu',
    "price" DECIMAL(12,2) NOT NULL DEFAULT 0,
    "cost" DECIMAL(12,2),
    "description" TEXT,
    "available" BOOLEAN NOT NULL DEFAULT true,
    "preparation_time" INTEGER NOT NULL DEFAULT 15,
    "image_url" TEXT,
    "rating" DECIMAL(3,2),
    "review_count" INTEGER,
    "inventory_product_id" UUID,
    "inventory_stock" INTEGER,
    "options" JSONB NOT NULL DEFAULT '[]',
    "ingredients" JSONB NOT NULL DEFAULT '[]',
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "restaurant_menu_items_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "restaurant_orders" (
    "id" UUID NOT NULL DEFAULT uuid_generate_v4(),
    "business_id" UUID NOT NULL,
    "table_id" UUID,
    "table_number" INTEGER,
    "room_id" TEXT,
    "guest_id" TEXT,
    "order_target_type" TEXT,
    "order_target_label" TEXT,
    "customer_id" UUID,
    "customer_name" TEXT,
    "customer_phone" TEXT,
    "customer_email" TEXT,
    "items" JSONB NOT NULL DEFAULT '[]',
    "subtotal" DECIMAL(12,2) NOT NULL DEFAULT 0,
    "tax" DECIMAL(12,2) NOT NULL DEFAULT 0,
    "discount" DECIMAL(12,2) NOT NULL DEFAULT 0,
    "total" DECIMAL(12,2) NOT NULL DEFAULT 0,
    "status" TEXT NOT NULL DEFAULT 'pending',
    "payment_status" TEXT NOT NULL DEFAULT 'pending',
    "assigned_chef_id" UUID,
    "assigned_waiter_id" UUID,
    "payment_methods" JSONB NOT NULL DEFAULT '[]',
    "payment_breakdown" JSONB NOT NULL DEFAULT '[]',
    "notes" TEXT,
    "order_type" TEXT NOT NULL DEFAULT 'dine-in',
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "completed_at" TIMESTAMPTZ(6),
    "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "restaurant_orders_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "restaurant_reservations" (
    "id" UUID NOT NULL DEFAULT uuid_generate_v4(),
    "business_id" UUID NOT NULL,
    "customer_name" TEXT NOT NULL,
    "customer_phone" TEXT NOT NULL,
    "guest_count" INTEGER NOT NULL DEFAULT 1,
    "reservation_date_time" TIMESTAMPTZ(6) NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'pending',
    "special_requests" TEXT,
    "table_id" UUID,
    "table_number" INTEGER,
    "assigned_waiter_id" UUID,
    "assigned_waiter_name" TEXT,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "restaurant_reservations_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "restaurant_staff" (
    "id" UUID NOT NULL DEFAULT uuid_generate_v4(),
    "business_id" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "phone" TEXT,
    "role" TEXT NOT NULL DEFAULT 'waiter',
    "active" BOOLEAN NOT NULL DEFAULT true,
    "sections" JSONB NOT NULL DEFAULT '[]',
    "permissions" JSONB NOT NULL DEFAULT '[]',
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "restaurant_staff_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "restaurant_tables" (
    "id" UUID NOT NULL DEFAULT uuid_generate_v4(),
    "business_id" UUID NOT NULL,
    "table_number" INTEGER NOT NULL,
    "capacity" INTEGER NOT NULL DEFAULT 2,
    "status" TEXT NOT NULL DEFAULT 'available',
    "assigned_waiter_id" UUID,
    "assigned_waiter_name" TEXT,
    "reserved_until" TIMESTAMPTZ(6),
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "restaurant_tables_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "restaurant_waste" (
    "id" UUID NOT NULL DEFAULT uuid_generate_v4(),
    "business_id" UUID NOT NULL,
    "product_id" UUID NOT NULL,
    "product_name" TEXT NOT NULL,
    "quantity" DECIMAL(12,2) NOT NULL,
    "unit" TEXT NOT NULL DEFAULT 'unit',
    "type" TEXT NOT NULL DEFAULT 'spoilage',
    "reason" TEXT,
    "cost_impact" DECIMAL(12,2) NOT NULL DEFAULT 0,
    "remaining_quantity" DECIMAL(12,2) NOT NULL DEFAULT 0,
    "recorded_by_id" UUID,
    "recorded_by_name" TEXT,
    "recorded_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "restaurant_waste_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "returns" (
    "id" UUID NOT NULL DEFAULT uuid_generate_v4(),
    "business_id" UUID NOT NULL,
    "sale_id" UUID NOT NULL,
    "reason" TEXT,
    "refund_method" TEXT,
    "refund_amount" DECIMAL(12,2) NOT NULL DEFAULT 0,
    "exclude_from_totals" BOOLEAN NOT NULL DEFAULT false,
    "items_returned" JSONB NOT NULL DEFAULT '[]',
    "processed_by_id" UUID,
    "processed_by_name" TEXT,
    "entered_by_id" UUID,
    "entered_by_name" TEXT,
    "entered_by_email" TEXT,
    "entered_by_role" TEXT,
    "sale_reference" TEXT,
    "sold_by_id" UUID,
    "sold_by_name" TEXT,
    "customer_id" UUID,
    "customer_name" TEXT,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "returns_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "sale_deletions" (
    "id" UUID NOT NULL DEFAULT uuid_generate_v4(),
    "business_id" UUID NOT NULL,
    "sale_id" UUID NOT NULL,
    "deleted_by" UUID,
    "reason" TEXT,
    "sale_snapshot" JSONB NOT NULL DEFAULT '{}',
    "items_snapshot" JSONB NOT NULL DEFAULT '[]',
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "sale_deletions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "sale_items" (
    "id" UUID NOT NULL DEFAULT uuid_generate_v4(),
    "sale_id" UUID NOT NULL,
    "product_id" UUID,
    "product_name" TEXT NOT NULL,
    "quantity" DECIMAL(12,2) NOT NULL,
    "unit_price" DECIMAL(12,2) NOT NULL,
    "discount" DECIMAL(12,2) DEFAULT 0,
    "total" DECIMAL(12,2) NOT NULL,
    "pricing_mode" TEXT,
    "inventory_unit" TEXT,
    "sale_unit" TEXT,
    "sale_unit_multiplier" DECIMAL(12,2) DEFAULT 1,
    "legacy_firestore_id" TEXT,

    CONSTRAINT "sale_items_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "sales" (
    "id" UUID NOT NULL DEFAULT uuid_generate_v4(),
    "business_id" UUID NOT NULL,
    "customer_id" UUID,
    "store_id" UUID,
    "worker_id" UUID,
    "worker_name" TEXT,
    "total_amount" DECIMAL(12,2) NOT NULL,
    "discount_amount" DECIMAL(12,2) DEFAULT 0,
    "tax_amount" DECIMAL(12,2) DEFAULT 0,
    "final_amount" DECIMAL(12,2) NOT NULL,
    "payment_method" TEXT NOT NULL,
    "payment_breakdown" JSONB NOT NULL DEFAULT '[]',
    "status" TEXT NOT NULL DEFAULT 'completed',
    "notes" TEXT,
    "created_by" UUID NOT NULL,
    "sale_type" TEXT DEFAULT 'retail',
    "created_at" TIMESTAMPTZ(6) DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) DEFAULT CURRENT_TIMESTAMP,
    "legacy_firestore_id" TEXT,
    "return_amount" DECIMAL(12,2) NOT NULL DEFAULT 0,
    "returned_quantities" JSONB NOT NULL DEFAULT '{}',
    "has_return" BOOLEAN NOT NULL DEFAULT false,

    CONSTRAINT "sales_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "stores" (
    "id" UUID NOT NULL DEFAULT uuid_generate_v4(),
    "business_id" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "location" TEXT,
    "address" TEXT,
    "phone" TEXT,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "legacy_firestore_id" TEXT,

    CONSTRAINT "stores_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "subscription_events" (
    "id" UUID NOT NULL DEFAULT uuid_generate_v4(),
    "user_id" UUID,
    "business_id" UUID,
    "action" TEXT NOT NULL,
    "plan_id" TEXT,
    "plan_tier" TEXT,
    "plan_family" TEXT,
    "amount" DECIMAL(12,2),
    "receipt_url" TEXT,
    "start_date" TIMESTAMPTZ(6),
    "end_date" TIMESTAMPTZ(6),
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "subscription_events_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "subscription_requests" (
    "id" UUID NOT NULL DEFAULT uuid_generate_v4(),
    "business_id" UUID,
    "user_id" UUID,
    "plan_id" TEXT,
    "plan_name" TEXT,
    "amount" DECIMAL(12,2) DEFAULT 0,
    "currency" TEXT DEFAULT 'NGN',
    "status" TEXT DEFAULT 'pending',
    "payment_method" TEXT,
    "transaction_id" TEXT,
    "notes" TEXT,
    "created_at" TIMESTAMPTZ(6) DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "subscription_requests_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "subscription_transactions" (
    "id" UUID NOT NULL DEFAULT uuid_generate_v4(),
    "business_id" UUID NOT NULL,
    "user_id" UUID,
    "amount" DECIMAL(12,2) NOT NULL,
    "plan" TEXT NOT NULL,
    "transaction_id" TEXT,
    "status" TEXT DEFAULT 'pending',
    "reference" TEXT,
    "created_at" TIMESTAMPTZ(6) DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "subscription_transactions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "sync_audit_log" (
    "id" BIGSERIAL NOT NULL,
    "business_id" UUID,
    "entity_type" TEXT NOT NULL,
    "entity_id" TEXT,
    "action" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'pending',
    "conflict_resolved" BOOLEAN DEFAULT false,
    "local_updated_at" TIMESTAMPTZ(6),
    "server_updated_at" TIMESTAMPTZ(6),
    "payload" JSONB,
    "error_message" TEXT,
    "synced_by" UUID,
    "created_at" TIMESTAMPTZ(6) DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "sync_audit_log_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "workers" (
    "id" UUID NOT NULL DEFAULT uuid_generate_v4(),
    "email" TEXT,
    "password_hash" TEXT,
    "full_name" TEXT NOT NULL,
    "phone" TEXT,
    "role" TEXT NOT NULL DEFAULT 'staff',
    "business_id" UUID NOT NULL,
    "store_id" UUID,
    "is_active" BOOLEAN DEFAULT true,
    "permissions" JSONB DEFAULT '{}',
    "pin" TEXT,
    "commission_percentage" DECIMAL(5,2) DEFAULT 0,
    "created_at" TIMESTAMPTZ(6) DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) DEFAULT CURRENT_TIMESTAMP,
    "legacy_firestore_id" TEXT,
    "teamId" INTEGER,

    CONSTRAINT "workers_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "administrative_plans" (
    "id" UUID NOT NULL DEFAULT uuid_generate_v4(),
    "identifier" VARCHAR(100) NOT NULL,
    "tier" "AdministrativeSubscriptionTier" NOT NULL,
    "period" "SubscriptionPeriod" NOT NULL,
    "storage_gb" INTEGER,
    "staff_limit" INTEGER,
    "client_limit" INTEGER,
    "branch_limit" INTEGER,
    "price" DECIMAL(12,2) NOT NULL,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "administrative_plans_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "administrative_subscriptions" (
    "id" UUID NOT NULL DEFAULT uuid_generate_v4(),
    "business_id" UUID NOT NULL,
    "plan_id" UUID NOT NULL,
    "status" "SubscriptionStatus" NOT NULL DEFAULT 'PENDING',
    "amount_paid" DECIMAL(12,2) NOT NULL,
    "starts_at" TIMESTAMPTZ(6) NOT NULL,
    "expires_at" TIMESTAMPTZ(6) NOT NULL,
    "cancelled_at" TIMESTAMPTZ(6),
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "administrative_subscriptions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "administrative_usage" (
    "id" UUID NOT NULL DEFAULT uuid_generate_v4(),
    "business_id" UUID NOT NULL,
    "storage_bytes" BIGINT NOT NULL DEFAULT 0,
    "staff_count" INTEGER NOT NULL DEFAULT 0,
    "client_count" INTEGER NOT NULL DEFAULT 0,
    "branch_count" INTEGER NOT NULL DEFAULT 0,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "administrative_usage_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "administrative_clients" (
    "id" UUID NOT NULL DEFAULT uuid_generate_v4(),
    "business_id" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "company_name" TEXT,
    "location" TEXT,
    "contact_address" TEXT,
    "portal_credentials" JSONB NOT NULL DEFAULT '[]',
    "revenue_access_pin_hash" TEXT,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "archived_at" TIMESTAMPTZ(6),
    "created_by" UUID,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "administrative_clients_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "administrative_client_workers" (
    "client_id" UUID NOT NULL,
    "worker_id" UUID NOT NULL,
    "assigned_by" UUID,
    "assigned_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "administrative_client_workers_pkey" PRIMARY KEY ("client_id","worker_id")
);

-- CreateTable
CREATE TABLE "administrative_document_folders" (
    "id" UUID NOT NULL DEFAULT uuid_generate_v4(),
    "business_id" UUID NOT NULL,
    "client_id" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "created_by" UUID,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "administrative_document_folders_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "administrative_documents" (
    "id" UUID NOT NULL DEFAULT uuid_generate_v4(),
    "business_id" UUID NOT NULL,
    "client_id" UUID NOT NULL,
    "folder_id" UUID,
    "file_name" TEXT NOT NULL,
    "file_url" TEXT NOT NULL,
    "file_size_bytes" BIGINT,
    "mime_type" TEXT,
    "status" TEXT NOT NULL DEFAULT 'stored',
    "uploaded_by" UUID,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "administrative_documents_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "administrative_tasks" (
    "id" UUID NOT NULL DEFAULT uuid_generate_v4(),
    "business_id" UUID NOT NULL,
    "client_id" UUID,
    "document_id" UUID,
    "title" TEXT NOT NULL,
    "remark" TEXT,
    "assigned_to" UUID,
    "assigned_by" UUID,
    "due_at" TIMESTAMPTZ(6),
    "priority" TEXT NOT NULL DEFAULT 'normal',
    "status" TEXT NOT NULL DEFAULT 'assigned',
    "completed_at" TIMESTAMPTZ(6),
    "reviewed_by" UUID,
    "reviewed_at" TIMESTAMPTZ(6),
    "review_action" TEXT,
    "submitted_version_id" UUID,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "administrative_tasks_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "administrative_obligations" (
    "id" UUID NOT NULL DEFAULT uuid_generate_v4(),
    "business_id" UUID NOT NULL,
    "client_id" UUID NOT NULL,
    "title" TEXT NOT NULL,
    "recurrence_type" TEXT NOT NULL,
    "interval_days" INTEGER NOT NULL,
    "fixed_day_of_month" INTEGER,
    "next_due_at" TIMESTAMPTZ(6) NOT NULL,
    "last_completed_at" TIMESTAMPTZ(6),
    "assigned_to" UUID,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "created_by" UUID,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "administrative_obligations_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "administrative_activity_log" (
    "id" UUID NOT NULL DEFAULT uuid_generate_v4(),
    "business_id" UUID NOT NULL,
    "client_id" UUID,
    "actor_id" UUID,
    "action" TEXT NOT NULL,
    "entity_type" TEXT NOT NULL,
    "entity_id" UUID,
    "metadata" JSONB NOT NULL DEFAULT '{}',
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "administrative_activity_log_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "administrative_document_versions" (
    "id" UUID NOT NULL DEFAULT uuid_generate_v4(),
    "business_id" UUID NOT NULL,
    "document_id" UUID NOT NULL,
    "version_number" INTEGER NOT NULL,
    "file_name" TEXT NOT NULL,
    "file_url" TEXT NOT NULL,
    "file_size_bytes" BIGINT,
    "mime_type" TEXT,
    "created_by" UUID,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "administrative_document_versions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "administrative_task_comments" (
    "id" UUID NOT NULL DEFAULT uuid_generate_v4(),
    "task_id" UUID NOT NULL,
    "business_id" UUID NOT NULL,
    "author_id" UUID,
    "body" TEXT NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "administrative_task_comments_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "administrative_calendar_events" (
    "id" UUID NOT NULL DEFAULT uuid_generate_v4(),
    "business_id" UUID NOT NULL,
    "client_id" UUID,
    "title" TEXT NOT NULL,
    "description" TEXT,
    "starts_at" TIMESTAMPTZ(6) NOT NULL,
    "created_by" UUID,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "administrative_calendar_events_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "administrative_invoices" (
    "id" UUID NOT NULL DEFAULT uuid_generate_v4(),
    "business_id" UUID NOT NULL,
    "client_id" UUID NOT NULL,
    "invoice_number" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'draft',
    "currency" TEXT NOT NULL DEFAULT 'NGN',
    "issue_date" DATE NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "due_date" DATE,
    "subtotal" DECIMAL(14,2) NOT NULL DEFAULT 0,
    "tax_amount" DECIMAL(14,2) NOT NULL DEFAULT 0,
    "total_amount" DECIMAL(14,2) NOT NULL DEFAULT 0,
    "paid_amount" DECIMAL(14,2) NOT NULL DEFAULT 0,
    "notes" TEXT,
    "sent_at" TIMESTAMPTZ(6),
    "paid_at" TIMESTAMPTZ(6),
    "created_by" UUID,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "administrative_invoices_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "administrative_invoice_items" (
    "id" UUID NOT NULL DEFAULT uuid_generate_v4(),
    "invoice_id" UUID NOT NULL,
    "description" TEXT NOT NULL,
    "quantity" DECIMAL(12,2) NOT NULL DEFAULT 1,
    "unit_price" DECIMAL(14,2) NOT NULL DEFAULT 0,
    "line_total" DECIMAL(14,2) NOT NULL DEFAULT 0,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "administrative_invoice_items_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "administrative_financial_entries" (
    "id" UUID NOT NULL DEFAULT uuid_generate_v4(),
    "business_id" UUID NOT NULL,
    "client_id" UUID,
    "invoice_id" UUID,
    "entry_type" TEXT NOT NULL,
    "amount" DECIMAL(14,2) NOT NULL,
    "occurred_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "description" TEXT NOT NULL,
    "created_by" UUID,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "administrative_financial_entries_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "teams" (
    "id" SERIAL NOT NULL,
    "business_id" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "description" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "teams_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "tasks" (
    "id" SERIAL NOT NULL,
    "business_id" UUID NOT NULL,
    "team_id" INTEGER,
    "worker_id" UUID,
    "title" TEXT NOT NULL,
    "description" TEXT,
    "status" "TaskStatus" NOT NULL DEFAULT 'INPROGRESS',
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "tasks_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "clients" (
    "id" SERIAL NOT NULL,
    "business_id" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "client_code" TEXT,
    "email" TEXT,
    "phone" TEXT,
    "address" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "clients_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "obligations" (
    "id" SERIAL NOT NULL,
    "business_id" UUID NOT NULL,
    "client_id" INTEGER,
    "title" TEXT NOT NULL,
    "description" TEXT,
    "note" TEXT,
    "type" "ObligationType" NOT NULL,
    "due_date" TIMESTAMP(3),
    "duration_days" INTEGER,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "obligations_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "obligation_expenses" (
    "id" SERIAL NOT NULL,
    "business_id" UUID NOT NULL,
    "obligation_id" INTEGER NOT NULL,
    "client_id" INTEGER,
    "worker_id" UUID,
    "amount" DECIMAL(12,2) NOT NULL,
    "date_incurred" TIMESTAMP(3) NOT NULL,
    "review" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "obligation_expenses_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "folders" (
    "id" SERIAL NOT NULL,
    "business_id" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "folders_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "documents" (
    "id" SERIAL NOT NULL,
    "business_id" UUID NOT NULL,
    "folder_id" INTEGER NOT NULL,
    "client_id" INTEGER,
    "name" TEXT NOT NULL,
    "storage_key" TEXT NOT NULL,
    "mime_type" TEXT,
    "size_bytes" BIGINT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "documents_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "archives" (
    "id" SERIAL NOT NULL,
    "business_id" UUID NOT NULL,
    "folder_id" INTEGER,
    "document_id" INTEGER NOT NULL,
    "data" TEXT,
    "review" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "archives_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "activities" (
    "id" UUID NOT NULL DEFAULT uuid_generate_v4(),
    "business_id" UUID NOT NULL,
    "business_member_id" UUID NOT NULL,
    "action" "ActivityAction" NOT NULL,
    "entity_type" TEXT NOT NULL,
    "entity_id" TEXT,
    "description" TEXT,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "activities_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "idx_admin_email_logs_created" ON "admin_email_logs"("created_at" DESC);

-- CreateIndex
CREATE INDEX "idx_admin_work_items_assigned_worker" ON "admin_work_items"("assigned_to_worker_id", "status");

-- CreateIndex
CREATE INDEX "idx_admin_work_items_status" ON "admin_work_items"("status", "priority");

-- CreateIndex
CREATE INDEX "idx_apartment_booking_payments_booking_id" ON "apartment_booking_payments"("booking_id");

-- CreateIndex
CREATE INDEX "idx_apartment_booking_payments_business_id" ON "apartment_booking_payments"("business_id");

-- CreateIndex
CREATE INDEX "idx_apartment_bookings_business" ON "apartment_bookings"("business_id", "created_at" DESC);

-- CreateIndex
CREATE INDEX "idx_apartment_bookings_unit_dates" ON "apartment_bookings"("unit_id", "check_in_date", "check_out_date", "status");

-- CreateIndex
CREATE INDEX "idx_apartment_units_apartment" ON "apartment_units"("business_id", "apartment_id", "name");

-- CreateIndex
CREATE INDEX "idx_apartments_business" ON "apartments"("business_id", "created_at" DESC);

-- CreateIndex
CREATE INDEX "idx_attendance_business" ON "attendance"("business_id");

-- CreateIndex
CREATE INDEX "idx_attendance_device" ON "attendance"("device_sn");

-- CreateIndex
CREATE INDEX "idx_attendance_timestamp" ON "attendance"("timestamp" DESC);

-- CreateIndex
CREATE INDEX "idx_attendance_worker" ON "attendance"("worker_id");

-- CreateIndex
CREATE INDEX "idx_bakery_resupplies_baker_id" ON "bakery_resupplies"("baker_id");

-- CreateIndex
CREATE INDEX "idx_bakery_resupplies_business_id" ON "bakery_resupplies"("business_id");

-- CreateIndex
CREATE INDEX "idx_bakery_resupplies_created_at" ON "bakery_resupplies"("created_at" DESC);

-- CreateIndex
CREATE INDEX "idx_bakery_resupplies_legacy_fs" ON "bakery_resupplies"("legacy_firestore_id");

-- CreateIndex
CREATE INDEX "idx_bar_invoices_business_id" ON "bar_invoices"("business_id");

-- CreateIndex
CREATE INDEX "idx_bar_tables_business_id" ON "bar_tables"("business_id");

-- CreateIndex
CREATE UNIQUE INDEX "bar_tables_business_id_label_key" ON "bar_tables"("business_id", "label");

-- CreateIndex
CREATE INDEX "idx_business_members_active" ON "business_members"("business_id", "is_active") WHERE (is_active = true);

-- CreateIndex
CREATE INDEX "idx_business_members_business" ON "business_members"("business_id");

-- CreateIndex
CREATE INDEX "idx_business_members_user" ON "business_members"("user_id");

-- CreateIndex
CREATE UNIQUE INDEX "business_members_user_id_business_id_key" ON "business_members"("user_id", "business_id");

-- CreateIndex
CREATE UNIQUE INDEX "idx_businesses_legacy_firestore_id" ON "businesses"("legacy_firestore_id") WHERE (legacy_firestore_id IS NOT NULL);

-- CreateIndex
CREATE INDEX "idx_businesses_active" ON "businesses"("is_active");

-- CreateIndex
CREATE INDEX "idx_businesses_owner" ON "businesses"("owner_id");

-- CreateIndex
CREATE INDEX "idx_businesses_restriction" ON "businesses"("is_restricted", "restriction_status");

-- CreateIndex
CREATE INDEX "idx_company_expenses_date" ON "company_expenses"("expense_date" DESC);

-- CreateIndex
CREATE INDEX "idx_customers_business" ON "customers"("business_id");

-- CreateIndex
CREATE INDEX "idx_customers_phone" ON "customers"("phone");

-- CreateIndex
CREATE UNIQUE INDEX "idx_customers_business_legacy_firestore_id" ON "customers"("business_id", "legacy_firestore_id") WHERE (legacy_firestore_id IS NOT NULL);

-- CreateIndex
CREATE INDEX "idx_device_tokens_user_id" ON "device_tokens"("user_id");

-- CreateIndex
CREATE UNIQUE INDEX "devices_serial_number_key" ON "devices"("serial_number");

-- CreateIndex
CREATE INDEX "idx_devices_serial" ON "devices"("serial_number");

-- CreateIndex
CREATE INDEX "idx_distributor_sales_business_id" ON "distributor_sales"("business_id");

-- CreateIndex
CREATE INDEX "idx_distributor_sales_created_at" ON "distributor_sales"("created_at" DESC);

-- CreateIndex
CREATE INDEX "idx_distributor_sales_distributor_id" ON "distributor_sales"("distributor_id");

-- CreateIndex
CREATE INDEX "idx_distributor_sales_legacy_fs" ON "distributor_sales"("legacy_firestore_id");

-- CreateIndex
CREATE INDEX "idx_distributors_business" ON "distributors"("business_id");

-- CreateIndex
CREATE INDEX "idx_drink_orders_business_id" ON "drink_orders"("business_id");

-- CreateIndex
CREATE INDEX "idx_expenses_business" ON "expenses"("business_id");

-- CreateIndex
CREATE UNIQUE INDEX "idx_expenses_business_legacy_firestore_id" ON "expenses"("business_id", "legacy_firestore_id") WHERE (legacy_firestore_id IS NOT NULL);

-- CreateIndex
CREATE INDEX "idx_hotel_folio_charges_business_id" ON "hotel_folio_charges"("business_id");

-- CreateIndex
CREATE INDEX "idx_hotel_folio_charges_reservation_id" ON "hotel_folio_charges"("reservation_id");

-- CreateIndex
CREATE INDEX "idx_hotel_guests_business_id" ON "hotel_guests"("business_id");

-- CreateIndex
CREATE UNIQUE INDEX "hotel_guests_business_id_guest_key_key" ON "hotel_guests"("business_id", "guest_key");

-- CreateIndex
CREATE INDEX "idx_hotel_reservations_business_id" ON "hotel_reservations"("business_id");

-- CreateIndex
CREATE INDEX "idx_hotel_rooms_business_id" ON "hotel_rooms"("business_id");

-- CreateIndex
CREATE INDEX "idx_hotel_service_orders_business_id" ON "hotel_service_orders"("business_id");

-- CreateIndex
CREATE INDEX "idx_inventory_business" ON "inventory"("business_id");

-- CreateIndex
CREATE INDEX "idx_inventory_category" ON "inventory"("category");

-- CreateIndex
CREATE INDEX "idx_inventory_low_stock" ON "inventory"("business_id", "quantity", "min_stock_level") WHERE (quantity <= min_stock_level);

-- CreateIndex
CREATE INDEX "idx_inventory_sku" ON "inventory"("sku");

-- CreateIndex
CREATE UNIQUE INDEX "idx_inventory_business_legacy_firestore_id" ON "inventory"("business_id", "legacy_firestore_id") WHERE (legacy_firestore_id IS NOT NULL);

-- CreateIndex
CREATE INDEX "idx_inventory_alert_acks_product" ON "inventory_alert_acks"("business_id", "product_id");

-- CreateIndex
CREATE INDEX "idx_inventory_batches_business_id" ON "inventory_batches"("business_id");

-- CreateIndex
CREATE INDEX "idx_inventory_batches_inventory_id" ON "inventory_batches"("inventory_id");

-- CreateIndex
CREATE INDEX "idx_inventory_batches_procurement_id" ON "inventory_batches"("procurement_id");

-- CreateIndex
CREATE INDEX "idx_inventory_history_business_id" ON "inventory_history"("business_id");

-- CreateIndex
CREATE INDEX "idx_inventory_history_inventory_id" ON "inventory_history"("inventory_id");

-- CreateIndex
CREATE INDEX "idx_inventory_history_legacy_fs" ON "inventory_history"("legacy_firestore_id");

-- CreateIndex
CREATE INDEX "idx_invoices_business_id" ON "invoices"("business_id", "created_at" DESC);

-- CreateIndex
CREATE INDEX "idx_invoices_legacy_fs" ON "invoices"("legacy_firestore_id");

-- CreateIndex
CREATE INDEX "idx_notifications_created_at" ON "notifications"("created_at" DESC);

-- CreateIndex
CREATE INDEX "idx_notifications_unread" ON "notifications"("user_id", "is_read") WHERE (is_read = false);

-- CreateIndex
CREATE INDEX "idx_notifications_user_id" ON "notifications"("user_id");

-- CreateIndex
CREATE INDEX "idx_password_reset_tokens_user_id" ON "password_reset_tokens"("user_id");

-- CreateIndex
CREATE INDEX "idx_payment_transactions_business" ON "payment_transactions"("business_id");

-- CreateIndex
CREATE INDEX "idx_payment_transactions_created" ON "payment_transactions"("created_at" DESC);

-- CreateIndex
CREATE INDEX "idx_petroleum_admin_cash_submissions_business" ON "petroleum_admin_cash_submissions"("business_id", "submission_date" DESC, "created_at" DESC);

-- CreateIndex
CREATE INDEX "idx_petroleum_bank_deposits_business" ON "petroleum_bank_deposits"("business_id", "deposit_date" DESC);

-- CreateIndex
CREATE INDEX "idx_petroleum_cash_entries_business" ON "petroleum_cash_entries"("business_id", "entry_date" DESC, "created_at" DESC);

-- CreateIndex
CREATE INDEX "idx_petroleum_cash_entries_source" ON "petroleum_cash_entries"("business_id", "source_type", "entry_date" DESC);

-- CreateIndex
CREATE INDEX "idx_petroleum_cash_total_correction_log_business" ON "petroleum_cash_total_correction_log"("business_id", "corrected_at" DESC);

-- CreateIndex
CREATE UNIQUE INDEX "idx_petroleum_cash_total_corrections_business" ON "petroleum_cash_total_corrections"("business_id");

-- CreateIndex
CREATE INDEX "idx_pharmacy_audit_log_business_id" ON "pharmacy_audit_log"("business_id");

-- CreateIndex
CREATE INDEX "idx_pharmacy_patients_business_id" ON "pharmacy_patients"("business_id");

-- CreateIndex
CREATE INDEX "idx_pharmacy_prescriptions_business_id" ON "pharmacy_prescriptions"("business_id");

-- CreateIndex
CREATE INDEX "idx_pharmacy_treatments_business_id" ON "pharmacy_treatments"("business_id");

-- CreateIndex
CREATE INDEX "idx_procurements_business" ON "procurements"("business_id");

-- CreateIndex
CREATE INDEX "idx_procurements_business_id" ON "procurements"("business_id");

-- CreateIndex
CREATE INDEX "idx_procurements_source_type" ON "procurements"("source_type");

-- CreateIndex
CREATE UNIQUE INDEX "profiles_email_key" ON "profiles"("email");

-- CreateIndex
CREATE UNIQUE INDEX "idx_profiles_legacy_firestore_id" ON "profiles"("legacy_firestore_id") WHERE (legacy_firestore_id IS NOT NULL);

-- CreateIndex
CREATE INDEX "idx_profiles_email" ON "profiles"("email");

-- CreateIndex
CREATE INDEX "idx_pump_daily_uploads_business_id" ON "pump_daily_uploads"("business_id");

-- CreateIndex
CREATE INDEX "idx_pump_daily_uploads_is_disputed" ON "pump_daily_uploads"("is_disputed");

-- CreateIndex
CREATE INDEX "idx_pump_daily_uploads_legacy_fs" ON "pump_daily_uploads"("legacy_firestore_id");

-- CreateIndex
CREATE INDEX "idx_pump_daily_uploads_pump_id" ON "pump_daily_uploads"("pump_id");

-- CreateIndex
CREATE INDEX "idx_pump_daily_uploads_status" ON "pump_daily_uploads"("business_id", "status", "uploaded_at" DESC);

-- CreateIndex
CREATE INDEX "idx_pump_daily_uploads_worker_status" ON "pump_daily_uploads"("business_id", "worker_id", "status", "uploaded_at" DESC);

-- CreateIndex
CREATE UNIQUE INDEX "idx_pump_daily_uploads_fingerprint" ON "pump_daily_uploads"("business_id", "pump_id", "upload_fingerprint") WHERE (upload_fingerprint IS NOT NULL);

-- CreateIndex
CREATE INDEX "idx_pump_upload_adjustments_business_id" ON "pump_upload_adjustments"("business_id");

-- CreateIndex
CREATE INDEX "idx_pump_upload_adjustments_legacy_fs" ON "pump_upload_adjustments"("legacy_firestore_id");

-- CreateIndex
CREATE INDEX "idx_pump_upload_adjustments_upload_id" ON "pump_upload_adjustments"("upload_id");

-- CreateIndex
CREATE INDEX "idx_pumps_business_id" ON "pumps"("business_id");

-- CreateIndex
CREATE INDEX "idx_pumps_legacy_fs" ON "pumps"("legacy_firestore_id");

-- CreateIndex
CREATE INDEX "idx_realtime_business" ON "realtime_subscriptions"("business_id");

-- CreateIndex
CREATE INDEX "idx_realtime_user" ON "realtime_subscriptions"("user_id");

-- CreateIndex
CREATE INDEX "idx_refresh_tokens_expires_at" ON "refresh_tokens"("expires_at");

-- CreateIndex
CREATE INDEX "idx_refresh_tokens_user_id" ON "refresh_tokens"("user_id");

-- CreateIndex
CREATE INDEX "idx_reorders_business_id" ON "reorders"("business_id");

-- CreateIndex
CREATE INDEX "idx_restaurant_menu_items_business_id" ON "restaurant_menu_items"("business_id");

-- CreateIndex
CREATE INDEX "idx_restaurant_orders_business_id" ON "restaurant_orders"("business_id");

-- CreateIndex
CREATE INDEX "idx_restaurant_reservations_business_id" ON "restaurant_reservations"("business_id");

-- CreateIndex
CREATE INDEX "idx_restaurant_staff_business_id" ON "restaurant_staff"("business_id");

-- CreateIndex
CREATE INDEX "idx_restaurant_tables_business_id" ON "restaurant_tables"("business_id");

-- CreateIndex
CREATE INDEX "idx_restaurant_waste_business_id" ON "restaurant_waste"("business_id");

-- CreateIndex
CREATE INDEX "idx_returns_business_id" ON "returns"("business_id");

-- CreateIndex
CREATE INDEX "idx_returns_sale_id" ON "returns"("sale_id");

-- CreateIndex
CREATE INDEX "idx_sale_deletions_business_id" ON "sale_deletions"("business_id");

-- CreateIndex
CREATE INDEX "idx_sale_items_sale" ON "sale_items"("sale_id");

-- CreateIndex
CREATE INDEX "idx_sales_business" ON "sales"("business_id");

-- CreateIndex
CREATE INDEX "idx_sales_created" ON "sales"("created_at" DESC);

-- CreateIndex
CREATE INDEX "idx_sales_payment" ON "sales"("payment_method");

-- CreateIndex
CREATE INDEX "idx_sales_status" ON "sales"("status");

-- CreateIndex
CREATE UNIQUE INDEX "idx_sales_business_legacy_firestore_id" ON "sales"("business_id", "legacy_firestore_id") WHERE (legacy_firestore_id IS NOT NULL);

-- CreateIndex
CREATE INDEX "idx_stores_business_id" ON "stores"("business_id");

-- CreateIndex
CREATE INDEX "idx_stores_legacy_fs" ON "stores"("legacy_firestore_id");

-- CreateIndex
CREATE INDEX "idx_subscription_events_business" ON "subscription_events"("business_id", "created_at" DESC);

-- CreateIndex
CREATE INDEX "idx_subscription_events_user" ON "subscription_events"("user_id", "created_at" DESC);

-- CreateIndex
CREATE INDEX "idx_subscription_requests_business" ON "subscription_requests"("business_id", "created_at" DESC);

-- CreateIndex
CREATE INDEX "idx_subscription_transactions_business" ON "subscription_transactions"("business_id");

-- CreateIndex
CREATE INDEX "idx_sync_audit_business" ON "sync_audit_log"("business_id");

-- CreateIndex
CREATE INDEX "idx_sync_audit_created" ON "sync_audit_log"("created_at" DESC);

-- CreateIndex
CREATE INDEX "idx_sync_audit_status" ON "sync_audit_log"("status");

-- CreateIndex
CREATE INDEX "idx_workers_business" ON "workers"("business_id");

-- CreateIndex
CREATE INDEX "idx_workers_email" ON "workers"("email");

-- CreateIndex
CREATE UNIQUE INDEX "idx_workers_business_legacy_firestore_id" ON "workers"("business_id", "legacy_firestore_id") WHERE (legacy_firestore_id IS NOT NULL);

-- CreateIndex
CREATE UNIQUE INDEX "administrative_plans_identifier_key" ON "administrative_plans"("identifier");

-- CreateIndex
CREATE INDEX "administrative_plans_tier_idx" ON "administrative_plans"("tier");

-- CreateIndex
CREATE INDEX "administrative_plans_is_active_idx" ON "administrative_plans"("is_active");

-- CreateIndex
CREATE UNIQUE INDEX "administrative_plans_tier_period_key" ON "administrative_plans"("tier", "period");

-- CreateIndex
CREATE INDEX "administrative_subscriptions_business_id_idx" ON "administrative_subscriptions"("business_id");

-- CreateIndex
CREATE INDEX "administrative_subscriptions_plan_id_idx" ON "administrative_subscriptions"("plan_id");

-- CreateIndex
CREATE INDEX "administrative_subscriptions_status_idx" ON "administrative_subscriptions"("status");

-- CreateIndex
CREATE INDEX "administrative_subscriptions_expires_at_idx" ON "administrative_subscriptions"("expires_at");

-- CreateIndex
CREATE UNIQUE INDEX "administrative_usage_business_id_key" ON "administrative_usage"("business_id");

-- CreateIndex
CREATE INDEX "administrative_clients_business_idx" ON "administrative_clients"("business_id");

-- CreateIndex
CREATE INDEX "administrative_clients_active_idx" ON "administrative_clients"("business_id", "is_active", "created_at" DESC);

-- CreateIndex
CREATE UNIQUE INDEX "administrative_document_folders_client_id_name_key" ON "administrative_document_folders"("client_id", "name");

-- CreateIndex
CREATE INDEX "administrative_documents_client_idx" ON "administrative_documents"("client_id", "folder_id");

-- CreateIndex
CREATE INDEX "administrative_tasks_assignee_idx" ON "administrative_tasks"("assigned_to", "due_at");

-- CreateIndex
CREATE INDEX "administrative_tasks_business_priority_idx" ON "administrative_tasks"("business_id", "priority", "due_at");

-- CreateIndex
CREATE INDEX "administrative_obligations_due_idx" ON "administrative_obligations"("business_id", "next_due_at");

-- CreateIndex
CREATE INDEX "administrative_activity_business_idx" ON "administrative_activity_log"("business_id", "created_at" DESC);

-- CreateIndex
CREATE INDEX "administrative_document_versions_document_idx" ON "administrative_document_versions"("document_id", "version_number" DESC);

-- CreateIndex
CREATE UNIQUE INDEX "administrative_document_versions_document_id_version_number_key" ON "administrative_document_versions"("document_id", "version_number");

-- CreateIndex
CREATE INDEX "administrative_task_comments_task_idx" ON "administrative_task_comments"("task_id", "created_at");

-- CreateIndex
CREATE INDEX "administrative_calendar_events_business_starts_idx" ON "administrative_calendar_events"("business_id", "starts_at");

-- CreateIndex
CREATE INDEX "administrative_invoices_business_status_idx" ON "administrative_invoices"("business_id", "status", "due_date");

-- CreateIndex
CREATE UNIQUE INDEX "administrative_invoices_business_id_invoice_number_key" ON "administrative_invoices"("business_id", "invoice_number");

-- CreateIndex
CREATE INDEX "administrative_financial_entries_business_idx" ON "administrative_financial_entries"("business_id", "entry_type", "occurred_at" DESC);

-- CreateIndex
CREATE INDEX "teams_business_id_idx" ON "teams"("business_id");

-- CreateIndex
CREATE INDEX "tasks_business_id_idx" ON "tasks"("business_id");

-- CreateIndex
CREATE INDEX "tasks_team_id_idx" ON "tasks"("team_id");

-- CreateIndex
CREATE INDEX "tasks_worker_id_idx" ON "tasks"("worker_id");

-- CreateIndex
CREATE INDEX "tasks_status_idx" ON "tasks"("status");

-- CreateIndex
CREATE INDEX "clients_business_id_idx" ON "clients"("business_id");

-- CreateIndex
CREATE INDEX "clients_client_code_idx" ON "clients"("client_code");

-- CreateIndex
CREATE UNIQUE INDEX "clients_business_id_client_code_key" ON "clients"("business_id", "client_code");

-- CreateIndex
CREATE INDEX "obligations_business_id_idx" ON "obligations"("business_id");

-- CreateIndex
CREATE INDEX "obligations_client_id_idx" ON "obligations"("client_id");

-- CreateIndex
CREATE INDEX "obligations_type_idx" ON "obligations"("type");

-- CreateIndex
CREATE INDEX "obligations_due_date_idx" ON "obligations"("due_date");

-- CreateIndex
CREATE INDEX "obligation_expenses_business_id_idx" ON "obligation_expenses"("business_id");

-- CreateIndex
CREATE INDEX "obligation_expenses_obligation_id_idx" ON "obligation_expenses"("obligation_id");

-- CreateIndex
CREATE INDEX "obligation_expenses_client_id_idx" ON "obligation_expenses"("client_id");

-- CreateIndex
CREATE INDEX "obligation_expenses_worker_id_idx" ON "obligation_expenses"("worker_id");

-- CreateIndex
CREATE INDEX "obligation_expenses_date_incurred_idx" ON "obligation_expenses"("date_incurred");

-- CreateIndex
CREATE INDEX "folders_business_id_idx" ON "folders"("business_id");

-- CreateIndex
CREATE INDEX "documents_business_id_idx" ON "documents"("business_id");

-- CreateIndex
CREATE INDEX "documents_folder_id_idx" ON "documents"("folder_id");

-- CreateIndex
CREATE INDEX "documents_client_id_idx" ON "documents"("client_id");

-- CreateIndex
CREATE INDEX "archives_business_id_idx" ON "archives"("business_id");

-- CreateIndex
CREATE INDEX "archives_folder_id_idx" ON "archives"("folder_id");

-- CreateIndex
CREATE INDEX "archives_document_id_idx" ON "archives"("document_id");

-- CreateIndex
CREATE INDEX "activities_business_id_idx" ON "activities"("business_id");

-- CreateIndex
CREATE INDEX "activities_business_member_id_idx" ON "activities"("business_member_id");

-- CreateIndex
CREATE INDEX "activities_entity_type_entity_id_idx" ON "activities"("entity_type", "entity_id");

-- CreateIndex
CREATE INDEX "activities_created_at_idx" ON "activities"("created_at");

-- AddForeignKey
ALTER TABLE "admin_work_items" ADD CONSTRAINT "admin_work_items_assigned_to_worker_id_fkey" FOREIGN KEY ("assigned_to_worker_id") REFERENCES "managecare_workers"("id") ON DELETE SET NULL ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "apartment_booking_payments" ADD CONSTRAINT "apartment_booking_payments_booking_id_fkey" FOREIGN KEY ("booking_id") REFERENCES "apartment_bookings"("id") ON DELETE CASCADE ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "apartment_booking_payments" ADD CONSTRAINT "apartment_booking_payments_business_id_fkey" FOREIGN KEY ("business_id") REFERENCES "businesses"("id") ON DELETE CASCADE ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "apartment_bookings" ADD CONSTRAINT "apartment_bookings_apartment_id_fkey" FOREIGN KEY ("apartment_id") REFERENCES "apartments"("id") ON DELETE SET NULL ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "apartment_bookings" ADD CONSTRAINT "apartment_bookings_business_id_fkey" FOREIGN KEY ("business_id") REFERENCES "businesses"("id") ON DELETE CASCADE ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "apartment_bookings" ADD CONSTRAINT "apartment_bookings_unit_id_fkey" FOREIGN KEY ("unit_id") REFERENCES "apartment_units"("id") ON DELETE SET NULL ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "apartment_units" ADD CONSTRAINT "apartment_units_apartment_id_fkey" FOREIGN KEY ("apartment_id") REFERENCES "apartments"("id") ON DELETE CASCADE ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "apartment_units" ADD CONSTRAINT "apartment_units_business_id_fkey" FOREIGN KEY ("business_id") REFERENCES "businesses"("id") ON DELETE CASCADE ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "apartments" ADD CONSTRAINT "apartments_business_id_fkey" FOREIGN KEY ("business_id") REFERENCES "businesses"("id") ON DELETE CASCADE ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "attendance" ADD CONSTRAINT "attendance_business_id_fkey" FOREIGN KEY ("business_id") REFERENCES "businesses"("id") ON DELETE CASCADE ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "attendance" ADD CONSTRAINT "attendance_worker_id_fkey" FOREIGN KEY ("worker_id") REFERENCES "workers"("id") ON DELETE SET NULL ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "bakery_resupplies" ADD CONSTRAINT "bakery_resupplies_business_id_fkey" FOREIGN KEY ("business_id") REFERENCES "businesses"("id") ON DELETE CASCADE ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "bakery_resupplies" ADD CONSTRAINT "bakery_resupplies_inventory_id_fkey" FOREIGN KEY ("inventory_id") REFERENCES "inventory"("id") ON DELETE CASCADE ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "bar_invoices" ADD CONSTRAINT "bar_invoices_business_id_fkey" FOREIGN KEY ("business_id") REFERENCES "businesses"("id") ON DELETE CASCADE ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "bar_tables" ADD CONSTRAINT "bar_tables_business_id_fkey" FOREIGN KEY ("business_id") REFERENCES "businesses"("id") ON DELETE CASCADE ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "business_members" ADD CONSTRAINT "business_members_business_id_fkey" FOREIGN KEY ("business_id") REFERENCES "businesses"("id") ON DELETE CASCADE ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "business_members" ADD CONSTRAINT "business_members_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "profiles"("id") ON DELETE CASCADE ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "businesses" ADD CONSTRAINT "businesses_owner_id_fkey" FOREIGN KEY ("owner_id") REFERENCES "profiles"("id") ON DELETE NO ACTION ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "customers" ADD CONSTRAINT "customers_business_id_fkey" FOREIGN KEY ("business_id") REFERENCES "businesses"("id") ON DELETE CASCADE ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "device_tokens" ADD CONSTRAINT "device_tokens_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "profiles"("id") ON DELETE CASCADE ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "devices" ADD CONSTRAINT "devices_business_id_fkey" FOREIGN KEY ("business_id") REFERENCES "businesses"("id") ON DELETE NO ACTION ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "distributor_sales" ADD CONSTRAINT "distributor_sales_business_id_fkey" FOREIGN KEY ("business_id") REFERENCES "businesses"("id") ON DELETE CASCADE ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "distributor_sales" ADD CONSTRAINT "distributor_sales_distributor_id_fkey" FOREIGN KEY ("distributor_id") REFERENCES "distributors"("id") ON DELETE CASCADE ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "distributor_sales" ADD CONSTRAINT "distributor_sales_sale_id_fkey" FOREIGN KEY ("sale_id") REFERENCES "sales"("id") ON DELETE SET NULL ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "distributors" ADD CONSTRAINT "distributors_business_id_fkey" FOREIGN KEY ("business_id") REFERENCES "businesses"("id") ON DELETE CASCADE ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "drink_orders" ADD CONSTRAINT "drink_orders_business_id_fkey" FOREIGN KEY ("business_id") REFERENCES "businesses"("id") ON DELETE CASCADE ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "expenses" ADD CONSTRAINT "expenses_business_id_fkey" FOREIGN KEY ("business_id") REFERENCES "businesses"("id") ON DELETE CASCADE ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "hotel_folio_charges" ADD CONSTRAINT "hotel_folio_charges_business_id_fkey" FOREIGN KEY ("business_id") REFERENCES "businesses"("id") ON DELETE CASCADE ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "hotel_guests" ADD CONSTRAINT "hotel_guests_business_id_fkey" FOREIGN KEY ("business_id") REFERENCES "businesses"("id") ON DELETE CASCADE ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "hotel_reservations" ADD CONSTRAINT "hotel_reservations_business_id_fkey" FOREIGN KEY ("business_id") REFERENCES "businesses"("id") ON DELETE CASCADE ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "hotel_rooms" ADD CONSTRAINT "hotel_rooms_business_id_fkey" FOREIGN KEY ("business_id") REFERENCES "businesses"("id") ON DELETE CASCADE ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "hotel_service_orders" ADD CONSTRAINT "hotel_service_orders_business_id_fkey" FOREIGN KEY ("business_id") REFERENCES "businesses"("id") ON DELETE CASCADE ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "inventory" ADD CONSTRAINT "inventory_business_id_fkey" FOREIGN KEY ("business_id") REFERENCES "businesses"("id") ON DELETE CASCADE ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "inventory_alert_acks" ADD CONSTRAINT "inventory_alert_acks_business_id_fkey" FOREIGN KEY ("business_id") REFERENCES "businesses"("id") ON DELETE CASCADE ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "inventory_alert_acks" ADD CONSTRAINT "inventory_alert_acks_product_id_fkey" FOREIGN KEY ("product_id") REFERENCES "inventory"("id") ON DELETE CASCADE ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "inventory_batches" ADD CONSTRAINT "inventory_batches_business_id_fkey" FOREIGN KEY ("business_id") REFERENCES "businesses"("id") ON DELETE CASCADE ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "inventory_batches" ADD CONSTRAINT "inventory_batches_procurement_id_fkey" FOREIGN KEY ("procurement_id") REFERENCES "procurements"("id") ON DELETE CASCADE ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "inventory_history" ADD CONSTRAINT "inventory_history_business_id_fkey" FOREIGN KEY ("business_id") REFERENCES "businesses"("id") ON DELETE CASCADE ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "inventory_history" ADD CONSTRAINT "inventory_history_inventory_id_fkey" FOREIGN KEY ("inventory_id") REFERENCES "inventory"("id") ON DELETE CASCADE ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "invoices" ADD CONSTRAINT "invoices_business_id_fkey" FOREIGN KEY ("business_id") REFERENCES "businesses"("id") ON DELETE CASCADE ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "notifications" ADD CONSTRAINT "notifications_business_id_fkey" FOREIGN KEY ("business_id") REFERENCES "businesses"("id") ON DELETE CASCADE ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "notifications" ADD CONSTRAINT "notifications_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "profiles"("id") ON DELETE CASCADE ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "payment_transactions" ADD CONSTRAINT "payment_transactions_business_id_fkey" FOREIGN KEY ("business_id") REFERENCES "businesses"("id") ON DELETE SET NULL ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "petroleum_admin_cash_submissions" ADD CONSTRAINT "petroleum_admin_cash_submissions_business_id_fkey" FOREIGN KEY ("business_id") REFERENCES "businesses"("id") ON DELETE CASCADE ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "petroleum_bank_deposits" ADD CONSTRAINT "petroleum_bank_deposits_business_id_fkey" FOREIGN KEY ("business_id") REFERENCES "businesses"("id") ON DELETE CASCADE ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "petroleum_cash_entries" ADD CONSTRAINT "petroleum_cash_entries_business_id_fkey" FOREIGN KEY ("business_id") REFERENCES "businesses"("id") ON DELETE CASCADE ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "petroleum_cash_entries" ADD CONSTRAINT "petroleum_cash_entries_sale_id_fkey" FOREIGN KEY ("sale_id") REFERENCES "sales"("id") ON DELETE SET NULL ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "petroleum_cash_entries" ADD CONSTRAINT "petroleum_cash_entries_upload_id_fkey" FOREIGN KEY ("upload_id") REFERENCES "pump_daily_uploads"("id") ON DELETE SET NULL ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "petroleum_cash_total_correction_log" ADD CONSTRAINT "petroleum_cash_total_correction_log_business_id_fkey" FOREIGN KEY ("business_id") REFERENCES "businesses"("id") ON DELETE CASCADE ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "petroleum_cash_total_corrections" ADD CONSTRAINT "petroleum_cash_total_corrections_business_id_fkey" FOREIGN KEY ("business_id") REFERENCES "businesses"("id") ON DELETE CASCADE ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "pharmacy_audit_log" ADD CONSTRAINT "pharmacy_audit_log_business_id_fkey" FOREIGN KEY ("business_id") REFERENCES "businesses"("id") ON DELETE CASCADE ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "pharmacy_patients" ADD CONSTRAINT "pharmacy_patients_business_id_fkey" FOREIGN KEY ("business_id") REFERENCES "businesses"("id") ON DELETE CASCADE ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "pharmacy_prescriptions" ADD CONSTRAINT "pharmacy_prescriptions_business_id_fkey" FOREIGN KEY ("business_id") REFERENCES "businesses"("id") ON DELETE CASCADE ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "pharmacy_prescriptions" ADD CONSTRAINT "pharmacy_prescriptions_patient_id_fkey" FOREIGN KEY ("patient_id") REFERENCES "pharmacy_patients"("id") ON DELETE SET NULL ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "pharmacy_treatments" ADD CONSTRAINT "pharmacy_treatments_business_id_fkey" FOREIGN KEY ("business_id") REFERENCES "businesses"("id") ON DELETE CASCADE ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "procurements" ADD CONSTRAINT "procurements_business_id_fkey" FOREIGN KEY ("business_id") REFERENCES "businesses"("id") ON DELETE CASCADE ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "profiles" ADD CONSTRAINT "profiles_current_business_id_fkey" FOREIGN KEY ("current_business_id") REFERENCES "businesses"("id") ON DELETE NO ACTION ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "profiles" ADD CONSTRAINT "profiles_subscription_business_id_fkey" FOREIGN KEY ("subscription_business_id") REFERENCES "businesses"("id") ON DELETE SET NULL ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "pump_daily_uploads" ADD CONSTRAINT "pump_daily_uploads_business_id_fkey" FOREIGN KEY ("business_id") REFERENCES "businesses"("id") ON DELETE CASCADE ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "pump_daily_uploads" ADD CONSTRAINT "pump_daily_uploads_pump_id_fkey" FOREIGN KEY ("pump_id") REFERENCES "pumps"("id") ON DELETE SET NULL ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "pump_upload_adjustments" ADD CONSTRAINT "pump_upload_adjustments_business_id_fkey" FOREIGN KEY ("business_id") REFERENCES "businesses"("id") ON DELETE CASCADE ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "pump_upload_adjustments" ADD CONSTRAINT "pump_upload_adjustments_upload_id_fkey" FOREIGN KEY ("upload_id") REFERENCES "pump_daily_uploads"("id") ON DELETE CASCADE ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "pumps" ADD CONSTRAINT "pumps_business_id_fkey" FOREIGN KEY ("business_id") REFERENCES "businesses"("id") ON DELETE CASCADE ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "realtime_subscriptions" ADD CONSTRAINT "realtime_subscriptions_business_id_fkey" FOREIGN KEY ("business_id") REFERENCES "businesses"("id") ON DELETE CASCADE ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "realtime_subscriptions" ADD CONSTRAINT "realtime_subscriptions_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "profiles"("id") ON DELETE CASCADE ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "reorders" ADD CONSTRAINT "reorders_business_id_fkey" FOREIGN KEY ("business_id") REFERENCES "businesses"("id") ON DELETE CASCADE ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "restaurant_menu_items" ADD CONSTRAINT "restaurant_menu_items_business_id_fkey" FOREIGN KEY ("business_id") REFERENCES "businesses"("id") ON DELETE CASCADE ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "restaurant_orders" ADD CONSTRAINT "restaurant_orders_business_id_fkey" FOREIGN KEY ("business_id") REFERENCES "businesses"("id") ON DELETE CASCADE ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "restaurant_reservations" ADD CONSTRAINT "restaurant_reservations_business_id_fkey" FOREIGN KEY ("business_id") REFERENCES "businesses"("id") ON DELETE CASCADE ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "restaurant_staff" ADD CONSTRAINT "restaurant_staff_business_id_fkey" FOREIGN KEY ("business_id") REFERENCES "businesses"("id") ON DELETE CASCADE ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "restaurant_tables" ADD CONSTRAINT "restaurant_tables_business_id_fkey" FOREIGN KEY ("business_id") REFERENCES "businesses"("id") ON DELETE CASCADE ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "restaurant_waste" ADD CONSTRAINT "restaurant_waste_business_id_fkey" FOREIGN KEY ("business_id") REFERENCES "businesses"("id") ON DELETE CASCADE ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "returns" ADD CONSTRAINT "returns_business_id_fkey" FOREIGN KEY ("business_id") REFERENCES "businesses"("id") ON DELETE CASCADE ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "returns" ADD CONSTRAINT "returns_sale_id_fkey" FOREIGN KEY ("sale_id") REFERENCES "sales"("id") ON DELETE CASCADE ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "sale_deletions" ADD CONSTRAINT "sale_deletions_business_id_fkey" FOREIGN KEY ("business_id") REFERENCES "businesses"("id") ON DELETE CASCADE ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "sale_items" ADD CONSTRAINT "sale_items_sale_id_fkey" FOREIGN KEY ("sale_id") REFERENCES "sales"("id") ON DELETE CASCADE ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "sales" ADD CONSTRAINT "sales_business_id_fkey" FOREIGN KEY ("business_id") REFERENCES "businesses"("id") ON DELETE CASCADE ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "stores" ADD CONSTRAINT "stores_business_id_fkey" FOREIGN KEY ("business_id") REFERENCES "businesses"("id") ON DELETE CASCADE ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "subscription_events" ADD CONSTRAINT "subscription_events_business_id_fkey" FOREIGN KEY ("business_id") REFERENCES "businesses"("id") ON DELETE SET NULL ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "subscription_requests" ADD CONSTRAINT "subscription_requests_business_id_fkey" FOREIGN KEY ("business_id") REFERENCES "businesses"("id") ON DELETE SET NULL ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "subscription_requests" ADD CONSTRAINT "subscription_requests_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "profiles"("id") ON DELETE SET NULL ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "subscription_transactions" ADD CONSTRAINT "subscription_transactions_business_id_fkey" FOREIGN KEY ("business_id") REFERENCES "businesses"("id") ON DELETE CASCADE ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "subscription_transactions" ADD CONSTRAINT "subscription_transactions_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "profiles"("id") ON DELETE NO ACTION ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "sync_audit_log" ADD CONSTRAINT "sync_audit_log_business_id_fkey" FOREIGN KEY ("business_id") REFERENCES "businesses"("id") ON DELETE CASCADE ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "sync_audit_log" ADD CONSTRAINT "sync_audit_log_synced_by_fkey" FOREIGN KEY ("synced_by") REFERENCES "profiles"("id") ON DELETE NO ACTION ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "workers" ADD CONSTRAINT "workers_business_id_fkey" FOREIGN KEY ("business_id") REFERENCES "businesses"("id") ON DELETE CASCADE ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "workers" ADD CONSTRAINT "workers_teamId_fkey" FOREIGN KEY ("teamId") REFERENCES "teams"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "administrative_subscriptions" ADD CONSTRAINT "administrative_subscriptions_plan_id_fkey" FOREIGN KEY ("plan_id") REFERENCES "administrative_plans"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "administrative_subscriptions" ADD CONSTRAINT "administrative_subscriptions_business_id_fkey" FOREIGN KEY ("business_id") REFERENCES "businesses"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "administrative_usage" ADD CONSTRAINT "administrative_usage_business_id_fkey" FOREIGN KEY ("business_id") REFERENCES "businesses"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "administrative_client_workers" ADD CONSTRAINT "administrative_client_workers_client_id_fkey" FOREIGN KEY ("client_id") REFERENCES "administrative_clients"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "administrative_client_workers" ADD CONSTRAINT "administrative_client_workers_worker_id_fkey" FOREIGN KEY ("worker_id") REFERENCES "workers"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "administrative_document_folders" ADD CONSTRAINT "administrative_document_folders_client_id_fkey" FOREIGN KEY ("client_id") REFERENCES "administrative_clients"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "administrative_documents" ADD CONSTRAINT "administrative_documents_client_id_fkey" FOREIGN KEY ("client_id") REFERENCES "administrative_clients"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "administrative_documents" ADD CONSTRAINT "administrative_documents_folder_id_fkey" FOREIGN KEY ("folder_id") REFERENCES "administrative_document_folders"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "administrative_tasks" ADD CONSTRAINT "administrative_tasks_client_id_fkey" FOREIGN KEY ("client_id") REFERENCES "administrative_clients"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "administrative_tasks" ADD CONSTRAINT "administrative_tasks_document_id_fkey" FOREIGN KEY ("document_id") REFERENCES "administrative_documents"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "administrative_tasks" ADD CONSTRAINT "administrative_tasks_assigned_to_fkey" FOREIGN KEY ("assigned_to") REFERENCES "workers"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "administrative_obligations" ADD CONSTRAINT "administrative_obligations_client_id_fkey" FOREIGN KEY ("client_id") REFERENCES "administrative_clients"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "administrative_activity_log" ADD CONSTRAINT "administrative_activity_log_client_id_fkey" FOREIGN KEY ("client_id") REFERENCES "administrative_clients"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "administrative_document_versions" ADD CONSTRAINT "administrative_document_versions_document_id_fkey" FOREIGN KEY ("document_id") REFERENCES "administrative_documents"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "administrative_task_comments" ADD CONSTRAINT "administrative_task_comments_task_id_fkey" FOREIGN KEY ("task_id") REFERENCES "administrative_tasks"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "administrative_calendar_events" ADD CONSTRAINT "administrative_calendar_events_client_id_fkey" FOREIGN KEY ("client_id") REFERENCES "administrative_clients"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "administrative_invoices" ADD CONSTRAINT "administrative_invoices_client_id_fkey" FOREIGN KEY ("client_id") REFERENCES "administrative_clients"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "administrative_invoice_items" ADD CONSTRAINT "administrative_invoice_items_invoice_id_fkey" FOREIGN KEY ("invoice_id") REFERENCES "administrative_invoices"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "administrative_financial_entries" ADD CONSTRAINT "administrative_financial_entries_client_id_fkey" FOREIGN KEY ("client_id") REFERENCES "administrative_clients"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "administrative_financial_entries" ADD CONSTRAINT "administrative_financial_entries_invoice_id_fkey" FOREIGN KEY ("invoice_id") REFERENCES "administrative_invoices"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "teams" ADD CONSTRAINT "teams_business_id_fkey" FOREIGN KEY ("business_id") REFERENCES "businesses"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "tasks" ADD CONSTRAINT "tasks_business_id_fkey" FOREIGN KEY ("business_id") REFERENCES "businesses"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "tasks" ADD CONSTRAINT "tasks_team_id_fkey" FOREIGN KEY ("team_id") REFERENCES "teams"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "tasks" ADD CONSTRAINT "tasks_worker_id_fkey" FOREIGN KEY ("worker_id") REFERENCES "workers"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "clients" ADD CONSTRAINT "clients_business_id_fkey" FOREIGN KEY ("business_id") REFERENCES "businesses"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "obligations" ADD CONSTRAINT "obligations_business_id_fkey" FOREIGN KEY ("business_id") REFERENCES "businesses"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "obligations" ADD CONSTRAINT "obligations_client_id_fkey" FOREIGN KEY ("client_id") REFERENCES "clients"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "obligation_expenses" ADD CONSTRAINT "obligation_expenses_business_id_fkey" FOREIGN KEY ("business_id") REFERENCES "businesses"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "obligation_expenses" ADD CONSTRAINT "obligation_expenses_obligation_id_fkey" FOREIGN KEY ("obligation_id") REFERENCES "obligations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "obligation_expenses" ADD CONSTRAINT "obligation_expenses_client_id_fkey" FOREIGN KEY ("client_id") REFERENCES "clients"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "obligation_expenses" ADD CONSTRAINT "obligation_expenses_worker_id_fkey" FOREIGN KEY ("worker_id") REFERENCES "workers"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "folders" ADD CONSTRAINT "folders_business_id_fkey" FOREIGN KEY ("business_id") REFERENCES "businesses"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "documents" ADD CONSTRAINT "documents_business_id_fkey" FOREIGN KEY ("business_id") REFERENCES "businesses"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "documents" ADD CONSTRAINT "documents_folder_id_fkey" FOREIGN KEY ("folder_id") REFERENCES "folders"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "documents" ADD CONSTRAINT "documents_client_id_fkey" FOREIGN KEY ("client_id") REFERENCES "clients"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "archives" ADD CONSTRAINT "archives_business_id_fkey" FOREIGN KEY ("business_id") REFERENCES "businesses"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "archives" ADD CONSTRAINT "archives_folder_id_fkey" FOREIGN KEY ("folder_id") REFERENCES "folders"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "archives" ADD CONSTRAINT "archives_document_id_fkey" FOREIGN KEY ("document_id") REFERENCES "documents"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "activities" ADD CONSTRAINT "activities_business_id_fkey" FOREIGN KEY ("business_id") REFERENCES "businesses"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "activities" ADD CONSTRAINT "activities_business_member_id_fkey" FOREIGN KEY ("business_member_id") REFERENCES "business_members"("id") ON DELETE CASCADE ON UPDATE CASCADE;
