CREATE TABLE "project_notes" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"project_id" uuid NOT NULL,
	"body" text NOT NULL,
	"pinned_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "project_notes" ADD CONSTRAINT "project_notes_project_id_projects_id_fk" FOREIGN KEY ("project_id") REFERENCES "public"."projects"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "project_notes_project_id_idx" ON "project_notes" USING btree ("project_id");;--> statement-breakpoint
-- Carry each project's single existing note across as its first note. The
-- projects.notes column is deliberately left in place: the deploy applies
-- migrations before swapping containers, so the old code must still be able to
-- select it. A follow-up migration drops it.
INSERT INTO "project_notes" ("project_id", "body", "created_at", "updated_at")
SELECT "id", "notes", "created_at", now() FROM "projects"
WHERE "notes" IS NOT NULL AND btrim("notes") <> '';
