ALTER TABLE "bookings" ADD COLUMN "commission_bp" integer DEFAULT 1000 NOT NULL;--> statement-breakpoint
ALTER TABLE "users" ADD COLUMN "founder_until" timestamp with time zone;