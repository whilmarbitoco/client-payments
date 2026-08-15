CREATE TABLE "app_settings" (
	"id" text PRIMARY KEY NOT NULL,
	"signups_enabled" boolean DEFAULT true NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_by_email" text,
	CONSTRAINT "app_settings_singleton" CHECK ("app_settings"."id" = 'singleton')
);
