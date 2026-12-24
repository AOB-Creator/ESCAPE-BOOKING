ALTER TABLE "bookings" ADD COLUMN "problem_kind" text;--> statement-breakpoint
ALTER TABLE "bookings" ADD COLUMN "problem_text" text;--> statement-breakpoint
ALTER TABLE "bookings" ADD COLUMN "problem_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "bookings" ADD COLUMN "problem_resolution" text;