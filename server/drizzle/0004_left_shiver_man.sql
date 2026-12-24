CREATE TABLE "prize_spins" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"booking_id" uuid NOT NULL,
	"user_id" uuid NOT NULL,
	"host_id" uuid,
	"prize_id" text NOT NULL,
	"kind" text NOT NULL,
	"title" text NOT NULL,
	"cost" integer NOT NULL,
	"status" text DEFAULT 'won' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "prize_spins_booking_id_unique" UNIQUE("booking_id")
);
--> statement-breakpoint
ALTER TABLE "prize_spins" ADD CONSTRAINT "prize_spins_booking_id_bookings_id_fk" FOREIGN KEY ("booking_id") REFERENCES "public"."bookings"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "prize_spins" ADD CONSTRAINT "prize_spins_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "prize_spins" ADD CONSTRAINT "prize_spins_host_id_users_id_fk" FOREIGN KEY ("host_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "prize_spins_month_idx" ON "prize_spins" USING btree ("created_at");