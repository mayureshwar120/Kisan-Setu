CREATE TYPE "public"."application_track" AS ENUM('ONLINE', 'OFFLINE');--> statement-breakpoint
CREATE TYPE "public"."benefit_type" AS ENUM('DIRECT_CASH', 'SUBSIDY', 'INSURANCE', 'CREDIT_SUBVENTION', 'INPUT_SUPPORT', 'PENSION');--> statement-breakpoint
CREATE TYPE "public"."citation_entity_type" AS ENUM('SCHEME_VERSION', 'ELIGIBILITY_RULE', 'BENEFIT_FORMULA', 'DOCUMENT_REQUIREMENT', 'FAQ');--> statement-breakpoint
CREATE TYPE "public"."coverage_status" AS ENUM('NOT_STARTED', 'INVENTORY_COMPLETE', 'PARTIALLY_VERIFIED', 'CORE_VERIFIED', 'COMPREHENSIVELY_REVIEWED');--> statement-breakpoint
CREATE TYPE "public"."document_requirement_type" AS ENUM('REQUIRED', 'CONDITIONAL', 'OPTIONAL');--> statement-breakpoint
CREATE TYPE "public"."link_health" AS ENUM('OK', 'SLOW', 'BROKEN');--> statement-breakpoint
CREATE TYPE "public"."rule_severity" AS ENUM('HARD', 'SOFT');--> statement-breakpoint
CREATE TYPE "public"."scheme_level" AS ENUM('CENTRAL', 'STATE', 'DISTRICT', 'REGION');--> statement-breakpoint
CREATE TYPE "public"."scheme_status" AS ENUM('UPCOMING', 'OPEN', 'ONGOING', 'CLOSED', 'DISCONTINUED');--> statement-breakpoint
CREATE TYPE "public"."source_kind" AS ENUM('GAZETTE', 'GUIDELINE', 'PORTAL', 'CIRCULAR', 'OPEN_DATA');--> statement-breakpoint
CREATE TYPE "public"."state_type" AS ENUM('STATE', 'UT');--> statement-breakpoint
CREATE TYPE "public"."translation_review_state" AS ENUM('DRAFT', 'IN_REVIEW', 'APPROVED');--> statement-breakpoint
CREATE TYPE "public"."triage_state" AS ENUM('NEW', 'ASSESSED', 'ACTIONED', 'IGNORED');--> statement-breakpoint
CREATE TYPE "public"."verification_state" AS ENUM('UNVERIFIED', 'UNDER_REVIEW', 'VERIFIED', 'STALE', 'WITHDRAWN');--> statement-breakpoint
CREATE TABLE "departments" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"slug" varchar(96) NOT NULL,
	"name_en" text NOT NULL,
	"name_hi" text NOT NULL,
	"name_mr" text NOT NULL,
	"level" "scheme_level" NOT NULL,
	"state_code" varchar(8),
	"official_domain" varchar(128) NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "districts" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"code" varchar(24) NOT NULL,
	"lgd_code" varchar(16) NOT NULL,
	"state_code" varchar(8) NOT NULL,
	"name_en" text NOT NULL,
	"name_hi" text NOT NULL,
	"name_mr" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "document_types" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"slug" varchar(80) NOT NULL,
	"name_en" text NOT NULL,
	"name_hi" text NOT NULL,
	"name_mr" text NOT NULL,
	"description_en" text NOT NULL,
	"description_hi" text NOT NULL,
	"description_mr" text NOT NULL,
	"where_to_get_en" text NOT NULL,
	"where_to_get_hi" text NOT NULL,
	"where_to_get_mr" text NOT NULL,
	"typical_time" text NOT NULL,
	"typical_cost" text NOT NULL,
	"validity" text NOT NULL,
	"common_mistakes" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"icon_name" varchar(48) DEFAULT 'FileText' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "sectors" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"slug" varchar(64) NOT NULL,
	"name_en" text NOT NULL,
	"name_hi" text NOT NULL,
	"name_mr" text NOT NULL,
	"description_en" text NOT NULL,
	"sort_order" integer DEFAULT 0 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "states" (
	"code" varchar(8) PRIMARY KEY NOT NULL,
	"lgd_code" varchar(16) NOT NULL,
	"name_en" text NOT NULL,
	"name_hi" text NOT NULL,
	"name_mr" text NOT NULL,
	"type" "state_type" NOT NULL,
	"wave" smallint DEFAULT 3 NOT NULL,
	"coverage_status" "coverage_status" DEFAULT 'NOT_STARTED' NOT NULL,
	"default_langs" jsonb DEFAULT '["en","hi"]'::jsonb NOT NULL,
	"official_portal_url" text NOT NULL,
	"helpline_number" varchar(48) NOT NULL,
	"helpline_verified_at" timestamp with time zone,
	"last_full_review_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "citations" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"entity_type" "citation_entity_type" NOT NULL,
	"entity_id" uuid NOT NULL,
	"source_id" uuid NOT NULL,
	"locator" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "coverage_snapshots" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"snapshot_date" date NOT NULL,
	"state_code" varchar(8) NOT NULL,
	"inventory_count" integer DEFAULT 0 NOT NULL,
	"verified_count" integer DEFAULT 0 NOT NULL,
	"under_review_count" integer DEFAULT 0 NOT NULL,
	"stale_count" integer DEFAULT 0 NOT NULL,
	"unverified_count" integer DEFAULT 0 NOT NULL,
	"coverage_status" "coverage_status" DEFAULT 'NOT_STARTED' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "official_links" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"url" text NOT NULL,
	"domain" varchar(160) NOT NULL,
	"allowlisted" boolean DEFAULT false NOT NULL,
	"last_checked_at" timestamp with time zone,
	"http_status" integer,
	"health" "link_health" DEFAULT 'OK' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "source_changes" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"source_id" uuid NOT NULL,
	"detected_at" timestamp with time zone DEFAULT now() NOT NULL,
	"previous_hash" varchar(128),
	"new_hash" varchar(128),
	"diff_summary" text,
	"diff_uri" text,
	"triage_state" "triage_state" DEFAULT 'NEW' NOT NULL,
	"assessed_by" text
);
--> statement-breakpoint
CREATE TABLE "sources" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"title" text NOT NULL,
	"publisher" text NOT NULL,
	"kind" "source_kind" NOT NULL,
	"url" text NOT NULL,
	"doc_ref" varchar(128),
	"retrieved_at" timestamp with time zone NOT NULL,
	"content_hash" varchar(128),
	"archive_uri" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "application_steps" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"version_id" uuid NOT NULL,
	"track" "application_track" NOT NULL,
	"position" integer NOT NULL,
	"title" jsonb NOT NULL,
	"description" jsonb NOT NULL,
	"official_link_id" uuid,
	"office_hint" jsonb
);
--> statement-breakpoint
CREATE TABLE "benefit_formulas" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"version_id" uuid NOT NULL,
	"formula_type" varchar(32) NOT NULL,
	"description" jsonb NOT NULL,
	"formula_text" text NOT NULL,
	"formula_ast" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"rate_percent" numeric(5, 2),
	"max_ceiling_inr" integer,
	"fixed_amount_inr" integer,
	"unit_cost_default_inr" integer,
	"installments" text,
	"cashflow_note" jsonb NOT NULL,
	"rate_date" date NOT NULL,
	"source_ref" text NOT NULL
);
--> statement-breakpoint
CREATE TABLE "document_requirements" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"version_id" uuid NOT NULL,
	"document_type_id" uuid NOT NULL,
	"requirement" "document_requirement_type" DEFAULT 'REQUIRED' NOT NULL,
	"condition_json" jsonb,
	"why_required" jsonb NOT NULL,
	"note" jsonb
);
--> statement-breakpoint
CREATE TABLE "eligibility_rules" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"version_id" uuid NOT NULL,
	"group_id" varchar(64) DEFAULT 'default' NOT NULL,
	"field" varchar(48) NOT NULL,
	"operator" varchar(24) NOT NULL,
	"value" jsonb NOT NULL,
	"severity" "rule_severity" DEFAULT 'HARD' NOT NULL,
	"label" jsonb NOT NULL,
	"fix_hint" jsonb,
	"sort_order" integer DEFAULT 0 NOT NULL
);
--> statement-breakpoint
CREATE TABLE "faqs" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"scheme_id" uuid NOT NULL,
	"version_id" uuid NOT NULL,
	"question" jsonb NOT NULL,
	"answer" jsonb NOT NULL,
	"sort_order" integer DEFAULT 0 NOT NULL
);
--> statement-breakpoint
CREATE TABLE "rule_test_cases" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"version_id" uuid NOT NULL,
	"name" text NOT NULL,
	"profile" jsonb NOT NULL,
	"expected_outcome" varchar(32) NOT NULL,
	"last_run_passed" boolean,
	"last_run_at" timestamp with time zone
);
--> statement-breakpoint
CREATE TABLE "scheme_geographies" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"scheme_id" uuid NOT NULL,
	"state_code" varchar(8) NOT NULL,
	"district_id" uuid
);
--> statement-breakpoint
CREATE TABLE "scheme_sectors" (
	"scheme_id" uuid NOT NULL,
	"sector_id" uuid NOT NULL,
	CONSTRAINT "scheme_sectors_scheme_id_sector_id_pk" PRIMARY KEY("scheme_id","sector_id")
);
--> statement-breakpoint
CREATE TABLE "scheme_translations" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"version_id" uuid NOT NULL,
	"lang" varchar(8) NOT NULL,
	"title" text NOT NULL,
	"short_benefit" text NOT NULL,
	"summary_30_sec" text NOT NULL,
	"who_is_it_for" text NOT NULL,
	"body" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"review_state" "translation_review_state" DEFAULT 'DRAFT' NOT NULL,
	"reviewer_id" varchar(120),
	"reviewed_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "scheme_versions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"scheme_id" uuid NOT NULL,
	"version_no" varchar(24) NOT NULL,
	"verification_state" "verification_state" DEFAULT 'UNVERIFIED' NOT NULL,
	"effective_from" date NOT NULL,
	"change_note" jsonb NOT NULL,
	"content" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"primary_source_id" uuid NOT NULL,
	"created_by" varchar(120) NOT NULL,
	"reviewed_by" varchar(120),
	"verified_at" timestamp with time zone,
	"expires_at" timestamp with time zone,
	"previous_version_id" uuid,
	"is_immutable" boolean DEFAULT false NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "two_person_rule_chk" CHECK ("scheme_versions"."reviewed_by" IS NULL OR "scheme_versions"."reviewed_by" <> "scheme_versions"."created_by"),
	CONSTRAINT "verified_requires_review_and_expiry_chk" CHECK ("scheme_versions"."verification_state" <> 'VERIFIED' OR ("scheme_versions"."reviewed_by" IS NOT NULL AND "scheme_versions"."reviewed_by" <> "scheme_versions"."created_by" AND "scheme_versions"."verified_at" IS NOT NULL AND "scheme_versions"."expires_at" IS NOT NULL))
);
--> statement-breakpoint
CREATE TABLE "schemes" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"slug" varchar(160) NOT NULL,
	"official_code" varchar(64),
	"level" "scheme_level" NOT NULL,
	"state_code" varchar(8),
	"department_id" uuid NOT NULL,
	"status" "scheme_status" DEFAULT 'UPCOMING' NOT NULL,
	"benefit_type" "benefit_type" NOT NULL,
	"target_farmer_types" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"max_benefit_inr" integer DEFAULT 0 NOT NULL,
	"deadline" date,
	"official_link_id" uuid,
	"current_version_id" uuid,
	"tags" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "departments" ADD CONSTRAINT "departments_state_code_states_code_fk" FOREIGN KEY ("state_code") REFERENCES "public"."states"("code") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "districts" ADD CONSTRAINT "districts_state_code_states_code_fk" FOREIGN KEY ("state_code") REFERENCES "public"."states"("code") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "citations" ADD CONSTRAINT "citations_source_id_sources_id_fk" FOREIGN KEY ("source_id") REFERENCES "public"."sources"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "coverage_snapshots" ADD CONSTRAINT "coverage_snapshots_state_code_states_code_fk" FOREIGN KEY ("state_code") REFERENCES "public"."states"("code") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "source_changes" ADD CONSTRAINT "source_changes_source_id_sources_id_fk" FOREIGN KEY ("source_id") REFERENCES "public"."sources"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "application_steps" ADD CONSTRAINT "application_steps_version_id_scheme_versions_id_fk" FOREIGN KEY ("version_id") REFERENCES "public"."scheme_versions"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "application_steps" ADD CONSTRAINT "application_steps_official_link_id_official_links_id_fk" FOREIGN KEY ("official_link_id") REFERENCES "public"."official_links"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "benefit_formulas" ADD CONSTRAINT "benefit_formulas_version_id_scheme_versions_id_fk" FOREIGN KEY ("version_id") REFERENCES "public"."scheme_versions"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "document_requirements" ADD CONSTRAINT "document_requirements_version_id_scheme_versions_id_fk" FOREIGN KEY ("version_id") REFERENCES "public"."scheme_versions"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "document_requirements" ADD CONSTRAINT "document_requirements_document_type_id_document_types_id_fk" FOREIGN KEY ("document_type_id") REFERENCES "public"."document_types"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "eligibility_rules" ADD CONSTRAINT "eligibility_rules_version_id_scheme_versions_id_fk" FOREIGN KEY ("version_id") REFERENCES "public"."scheme_versions"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "faqs" ADD CONSTRAINT "faqs_scheme_id_schemes_id_fk" FOREIGN KEY ("scheme_id") REFERENCES "public"."schemes"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "faqs" ADD CONSTRAINT "faqs_version_id_scheme_versions_id_fk" FOREIGN KEY ("version_id") REFERENCES "public"."scheme_versions"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "rule_test_cases" ADD CONSTRAINT "rule_test_cases_version_id_scheme_versions_id_fk" FOREIGN KEY ("version_id") REFERENCES "public"."scheme_versions"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "scheme_geographies" ADD CONSTRAINT "scheme_geographies_scheme_id_schemes_id_fk" FOREIGN KEY ("scheme_id") REFERENCES "public"."schemes"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "scheme_geographies" ADD CONSTRAINT "scheme_geographies_state_code_states_code_fk" FOREIGN KEY ("state_code") REFERENCES "public"."states"("code") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "scheme_geographies" ADD CONSTRAINT "scheme_geographies_district_id_districts_id_fk" FOREIGN KEY ("district_id") REFERENCES "public"."districts"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "scheme_sectors" ADD CONSTRAINT "scheme_sectors_scheme_id_schemes_id_fk" FOREIGN KEY ("scheme_id") REFERENCES "public"."schemes"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "scheme_sectors" ADD CONSTRAINT "scheme_sectors_sector_id_sectors_id_fk" FOREIGN KEY ("sector_id") REFERENCES "public"."sectors"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "scheme_translations" ADD CONSTRAINT "scheme_translations_version_id_scheme_versions_id_fk" FOREIGN KEY ("version_id") REFERENCES "public"."scheme_versions"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "scheme_versions" ADD CONSTRAINT "scheme_versions_scheme_id_schemes_id_fk" FOREIGN KEY ("scheme_id") REFERENCES "public"."schemes"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "scheme_versions" ADD CONSTRAINT "scheme_versions_primary_source_id_sources_id_fk" FOREIGN KEY ("primary_source_id") REFERENCES "public"."sources"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "schemes" ADD CONSTRAINT "schemes_state_code_states_code_fk" FOREIGN KEY ("state_code") REFERENCES "public"."states"("code") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "schemes" ADD CONSTRAINT "schemes_department_id_departments_id_fk" FOREIGN KEY ("department_id") REFERENCES "public"."departments"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "schemes" ADD CONSTRAINT "schemes_official_link_id_official_links_id_fk" FOREIGN KEY ("official_link_id") REFERENCES "public"."official_links"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "departments_slug_uq" ON "departments" USING btree ("slug");--> statement-breakpoint
CREATE UNIQUE INDEX "districts_code_uq" ON "districts" USING btree ("code");--> statement-breakpoint
CREATE UNIQUE INDEX "districts_lgd_code_uq" ON "districts" USING btree ("lgd_code");--> statement-breakpoint
CREATE UNIQUE INDEX "document_types_slug_uq" ON "document_types" USING btree ("slug");--> statement-breakpoint
CREATE UNIQUE INDEX "sectors_slug_uq" ON "sectors" USING btree ("slug");--> statement-breakpoint
CREATE UNIQUE INDEX "states_lgd_code_uq" ON "states" USING btree ("lgd_code");--> statement-breakpoint
CREATE UNIQUE INDEX "coverage_snapshots_date_state_uq" ON "coverage_snapshots" USING btree ("snapshot_date","state_code");--> statement-breakpoint
CREATE UNIQUE INDEX "official_links_url_uq" ON "official_links" USING btree ("url");--> statement-breakpoint
CREATE UNIQUE INDEX "application_steps_ver_track_pos_uq" ON "application_steps" USING btree ("version_id","track","position");--> statement-breakpoint
CREATE UNIQUE INDEX "benefit_formulas_version_uq" ON "benefit_formulas" USING btree ("version_id");--> statement-breakpoint
CREATE UNIQUE INDEX "document_requirements_ver_doc_uq" ON "document_requirements" USING btree ("version_id","document_type_id");--> statement-breakpoint
CREATE UNIQUE INDEX "scheme_geographies_scope_uq" ON "scheme_geographies" USING btree ("scheme_id","state_code","district_id");--> statement-breakpoint
CREATE UNIQUE INDEX "scheme_translations_ver_lang_uq" ON "scheme_translations" USING btree ("version_id","lang");--> statement-breakpoint
CREATE UNIQUE INDEX "scheme_versions_scheme_ver_uq" ON "scheme_versions" USING btree ("scheme_id","version_no");--> statement-breakpoint
CREATE UNIQUE INDEX "schemes_slug_uq" ON "schemes" USING btree ("slug");