CREATE TYPE "public"."external_source_system" AS ENUM('MYSCHEME', 'MAHARASHTRA_GR', 'DATA_GOV_IN', 'API_SETU', 'MANUAL');--> statement-breakpoint
CREATE TYPE "public"."import_action" AS ENUM('CREATED_UNVERIFIED', 'NEW_VERSION_UNVERIFIED', 'UNCHANGED_SKIPPED', 'DUPLICATE_FLAGGED', 'FAILED');--> statement-breakpoint
CREATE TYPE "public"."sync_run_status" AS ENUM('RUNNING', 'COMPLETED', 'PARTIAL', 'FAILED', 'DRY_RUN');--> statement-breakpoint
CREATE TABLE "external_scheme_records" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"source_system" "external_source_system" NOT NULL,
	"external_scheme_id" varchar(192) NOT NULL,
	"source_url" text NOT NULL,
	"normalized_name" text NOT NULL,
	"scheme_id" uuid NOT NULL,
	"latest_version_id" uuid,
	"latest_content_hash" varchar(128) NOT NULL,
	"source_published_at" timestamp with time zone,
	"retrieved_at" timestamp with time zone NOT NULL,
	"last_synced_at" timestamp with time zone DEFAULT now() NOT NULL,
	"raw_payload" jsonb NOT NULL,
	"provenance" jsonb NOT NULL
);
--> statement-breakpoint
CREATE TABLE "import_audit_items" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"sync_run_id" uuid NOT NULL,
	"source_id" uuid,
	"external_scheme_record_id" uuid,
	"scheme_id" uuid,
	"version_id" uuid,
	"external_scheme_id" varchar(192) NOT NULL,
	"action" "import_action" NOT NULL,
	"duplicate_matches" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"diff_summary" text,
	"error_message" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "sync_runs" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"source_system" "external_source_system" NOT NULL,
	"status" "sync_run_status" DEFAULT 'RUNNING' NOT NULL,
	"mode" varchar(24) DEFAULT 'IMPORT' NOT NULL,
	"triggered_by" varchar(120) NOT NULL,
	"fetched_count" integer DEFAULT 0 NOT NULL,
	"created_count" integer DEFAULT 0 NOT NULL,
	"updated_count" integer DEFAULT 0 NOT NULL,
	"skipped_count" integer DEFAULT 0 NOT NULL,
	"duplicate_count" integer DEFAULT 0 NOT NULL,
	"error_count" integer DEFAULT 0 NOT NULL,
	"summary" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"error_message" text,
	"started_at" timestamp with time zone DEFAULT now() NOT NULL,
	"finished_at" timestamp with time zone
);
--> statement-breakpoint
ALTER TABLE "sources" ADD COLUMN "source_system" varchar(48);--> statement-breakpoint
ALTER TABLE "sources" ADD COLUMN "published_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "scheme_versions" ADD COLUMN "rejection_reason" text;--> statement-breakpoint
ALTER TABLE "scheme_versions" ADD COLUMN "field_reviews" jsonb DEFAULT '[]'::jsonb NOT NULL;--> statement-breakpoint
ALTER TABLE "external_scheme_records" ADD CONSTRAINT "external_scheme_records_scheme_id_schemes_id_fk" FOREIGN KEY ("scheme_id") REFERENCES "public"."schemes"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "external_scheme_records" ADD CONSTRAINT "external_scheme_records_latest_version_id_scheme_versions_id_fk" FOREIGN KEY ("latest_version_id") REFERENCES "public"."scheme_versions"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "import_audit_items" ADD CONSTRAINT "import_audit_items_sync_run_id_sync_runs_id_fk" FOREIGN KEY ("sync_run_id") REFERENCES "public"."sync_runs"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "import_audit_items" ADD CONSTRAINT "import_audit_items_source_id_sources_id_fk" FOREIGN KEY ("source_id") REFERENCES "public"."sources"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "import_audit_items" ADD CONSTRAINT "import_audit_items_external_scheme_record_id_external_scheme_records_id_fk" FOREIGN KEY ("external_scheme_record_id") REFERENCES "public"."external_scheme_records"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "import_audit_items" ADD CONSTRAINT "import_audit_items_scheme_id_schemes_id_fk" FOREIGN KEY ("scheme_id") REFERENCES "public"."schemes"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "import_audit_items" ADD CONSTRAINT "import_audit_items_version_id_scheme_versions_id_fk" FOREIGN KEY ("version_id") REFERENCES "public"."scheme_versions"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "external_scheme_records_sys_ext_uq" ON "external_scheme_records" USING btree ("source_system","external_scheme_id");