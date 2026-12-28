CREATE TABLE "tg_logins" (
	"token_hash" text PRIMARY KEY NOT NULL,
	"chat_id" text,
	"phone" text,
	"first_name" text,
	"expires_at" timestamp with time zone NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "users" ADD COLUMN "telegram_id" text;