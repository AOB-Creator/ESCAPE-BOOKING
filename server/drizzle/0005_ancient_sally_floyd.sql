ALTER TABLE "bookings" ADD COLUMN "arrival_code" text;--> statement-breakpoint
ALTER TABLE "bookings" ADD COLUMN "arrival_tries" integer DEFAULT 0 NOT NULL;