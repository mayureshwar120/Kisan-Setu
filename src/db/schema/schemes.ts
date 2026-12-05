import { sql } from "drizzle-orm";
import {
  boolean,
  check,
  date,
  index,
  integer,
  jsonb,
  numeric,
  pgTable,
  primaryKey,
  text,
  timestamp,
  uniqueIndex,
  uuid,
  varchar,
} from "drizzle-orm/pg-core";
import {
  applicationTrackEnum,
  benefitTypeEnum,
  documentRequirementEnum,
  ruleSeverityEnum,
  schemeLevelEnum,
  schemeStatusEnum,
  translationReviewStateEnum,
  verificationStateEnum,
} from "./enums";
import {
  departments,
  districts,
  documentTypes,
  type LocalizedJson,
  sectors,
  states,
} from "./reference";
import { officialLinks, sources } from "./sources";

export const schemes = pgTable(
  "schemes",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    slug: varchar("slug", { length: 160 }).notNull(),
    officialCode: varchar("official_code", { length: 64 }),
    level: schemeLevelEnum("level").notNull(),
    stateCode: varchar("state_code", { length: 8 }).references(() => states.code, {
      onDelete: "restrict",
    }),
    departmentId: uuid("department_id")
      .notNull()
      .references(() => departments.id, { onDelete: "restrict" }),
    status: schemeStatusEnum("status").notNull().default("UPCOMING"),
    benefitType: benefitTypeEnum("benefit_type").notNull(),
    targetFarmerTypes: jsonb("target_farmer_types")
      .$type<string[]>()
      .notNull()
      .default([]),
    maxBenefitInr: integer("max_benefit_inr").notNull().default(0),
    deadline: date("deadline"),
    officialLinkId: uuid("official_link_id").references(() => officialLinks.id, {
      onDelete: "set null",
    }),
    currentVersionId: uuid("current_version_id"),
    tags: jsonb("tags").$type<string[]>().notNull().default([]),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [uniqueIndex("schemes_slug_uq").on(t.slug)]
);

export const schemeSectors = pgTable(
  "scheme_sectors",
  {
    schemeId: uuid("scheme_id")
      .notNull()
      .references(() => schemes.id, { onDelete: "cascade" }),
    sectorId: uuid("sector_id")
      .notNull()
      .references(() => sectors.id, { onDelete: "restrict" }),
  },
  (t) => [primaryKey({ columns: [t.schemeId, t.sectorId] })]
);

export interface FieldReviewEntry {
  field: string;
  status: "APPROVED" | "NEEDS_EDIT" | "REJECTED";
  reviewedBy: string;
  reviewedAt: string;
  note?: string;
}

export const schemeVersions = pgTable(
  "scheme_versions",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    schemeId: uuid("scheme_id")
      .notNull()
      .references(() => schemes.id, { onDelete: "cascade" }),
    versionNo: varchar("version_no", { length: 24 }).notNull(),
    verificationState: verificationStateEnum("verification_state")
      .notNull()
      .default("UNVERIFIED"),
    effectiveFrom: date("effective_from").notNull(),
    changeNote: jsonb("change_note").$type<LocalizedJson>().notNull(),
    content: jsonb("content").$type<Record<string, unknown>>().notNull().default({}),
    primarySourceId: uuid("primary_source_id")
      .notNull()
      .references(() => sources.id, { onDelete: "restrict" }),
    createdBy: varchar("created_by", { length: 120 }).notNull(),
    reviewedBy: varchar("reviewed_by", { length: 120 }),
    verifiedAt: timestamp("verified_at", { withTimezone: true }),
    expiresAt: timestamp("expires_at", { withTimezone: true }),
    rejectionReason: text("rejection_reason"),
    fieldReviews: jsonb("field_reviews")
      .$type<FieldReviewEntry[]>()
      .notNull()
      .default([]),
    previousVersionId: uuid("previous_version_id"),
    isImmutable: boolean("is_immutable").notNull().default(false),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [
    uniqueIndex("scheme_versions_scheme_ver_uq").on(t.schemeId, t.versionNo),
    index("scheme_versions_scheme_state_idx").on(t.schemeId, t.verificationState),
    check(
      "two_person_rule_chk",
      sql`${t.reviewedBy} IS NULL OR ${t.reviewedBy} <> ${t.createdBy}`
    ),
    check(
      "verified_requires_review_and_expiry_chk",
      sql`${t.verificationState} <> 'VERIFIED' OR (${t.reviewedBy} IS NOT NULL AND ${t.reviewedBy} <> ${t.createdBy} AND ${t.verifiedAt} IS NOT NULL AND ${t.expiresAt} IS NOT NULL)`
    ),
  ]
);

export const schemeTranslations = pgTable(
  "scheme_translations",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    versionId: uuid("version_id")
      .notNull()
      .references(() => schemeVersions.id, { onDelete: "cascade" }),
    lang: varchar("lang", { length: 8 }).notNull(),
    title: text("title").notNull(),
    shortBenefit: text("short_benefit").notNull(),
    summary30Sec: text("summary_30_sec").notNull(),
    whoIsItFor: text("who_is_it_for").notNull(),
    body: jsonb("body").$type<Record<string, unknown>>().notNull().default({}),
    reviewState: translationReviewStateEnum("review_state")
      .notNull()
      .default("DRAFT"),
    reviewerId: varchar("reviewer_id", { length: 120 }),
    reviewedAt: timestamp("reviewed_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [uniqueIndex("scheme_translations_ver_lang_uq").on(t.versionId, t.lang)]
);

export const schemeGeographies = pgTable(
  "scheme_geographies",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    schemeId: uuid("scheme_id")
      .notNull()
      .references(() => schemes.id, { onDelete: "cascade" }),
    stateCode: varchar("state_code", { length: 8 })
      .notNull()
      .references(() => states.code, { onDelete: "cascade" }),
    districtId: uuid("district_id").references(() => districts.id, {
      onDelete: "cascade",
    }),
  },
  (t) => [
    uniqueIndex("scheme_geographies_scope_uq").on(
      t.schemeId,
      t.stateCode,
      t.districtId
    ),
  ]
);

export const eligibilityRules = pgTable("eligibility_rules", {
  id: uuid("id").defaultRandom().primaryKey(),
  versionId: uuid("version_id")
    .notNull()
    .references(() => schemeVersions.id, { onDelete: "cascade" }),
  groupId: varchar("group_id", { length: 64 }).notNull().default("default"),
  field: varchar("field", { length: 48 }).notNull(),
  operator: varchar("operator", { length: 24 }).notNull(),
  value: jsonb("value").$type<string[]>().notNull(),
  severity: ruleSeverityEnum("severity").notNull().default("HARD"),
  label: jsonb("label").$type<LocalizedJson>().notNull(),
  fixHint: jsonb("fix_hint").$type<LocalizedJson>(),
  sortOrder: integer("sort_order").notNull().default(0),
});

export const ruleTestCases = pgTable("rule_test_cases", {
  id: uuid("id").defaultRandom().primaryKey(),
  versionId: uuid("version_id")
    .notNull()
    .references(() => schemeVersions.id, { onDelete: "cascade" }),
  name: text("name").notNull(),
  profile: jsonb("profile").$type<Record<string, unknown>>().notNull(),
  expectedOutcome: varchar("expected_outcome", { length: 32 }).notNull(),
  lastRunPassed: boolean("last_run_passed"),
  lastRunAt: timestamp("last_run_at", { withTimezone: true }),
});

export const benefitFormulas = pgTable(
  "benefit_formulas",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    versionId: uuid("version_id")
      .notNull()
      .references(() => schemeVersions.id, { onDelete: "cascade" }),
    formulaType: varchar("formula_type", { length: 32 }).notNull(),
    description: jsonb("description").$type<LocalizedJson>().notNull(),
    formulaText: text("formula_text").notNull(),
    formulaAst: jsonb("formula_ast").$type<Record<string, unknown>>().notNull().default({}),
    ratePercent: numeric("rate_percent", { precision: 5, scale: 2 }),
    maxCeilingInr: integer("max_ceiling_inr"),
    fixedAmountInr: integer("fixed_amount_inr"),
    unitCostDefaultInr: integer("unit_cost_default_inr"),
    installments: text("installments"),
    cashflowNote: jsonb("cashflow_note").$type<LocalizedJson>().notNull(),
    rateDate: date("rate_date").notNull(),
    sourceRef: text("source_ref").notNull(),
  },
  (t) => [uniqueIndex("benefit_formulas_version_uq").on(t.versionId)]
);

export const documentRequirements = pgTable(
  "document_requirements",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    versionId: uuid("version_id")
      .notNull()
      .references(() => schemeVersions.id, { onDelete: "cascade" }),
    documentTypeId: uuid("document_type_id")
      .notNull()
      .references(() => documentTypes.id, { onDelete: "restrict" }),
    requirement: documentRequirementEnum("requirement").notNull().default("REQUIRED"),
    conditionJson: jsonb("condition_json").$type<Record<string, unknown>>(),
    whyRequired: jsonb("why_required").$type<LocalizedJson>().notNull(),
    note: jsonb("note").$type<LocalizedJson>(),
  },
  (t) => [
    uniqueIndex("document_requirements_ver_doc_uq").on(
      t.versionId,
      t.documentTypeId
    ),
  ]
);

export const applicationSteps = pgTable(
  "application_steps",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    versionId: uuid("version_id")
      .notNull()
      .references(() => schemeVersions.id, { onDelete: "cascade" }),
    track: applicationTrackEnum("track").notNull(),
    position: integer("position").notNull(),
    title: jsonb("title").$type<LocalizedJson>().notNull(),
    description: jsonb("description").$type<LocalizedJson>().notNull(),
    officialLinkId: uuid("official_link_id").references(() => officialLinks.id, {
      onDelete: "set null",
    }),
    officeHint: jsonb("office_hint").$type<LocalizedJson>(),
  },
  (t) => [
    uniqueIndex("application_steps_ver_track_pos_uq").on(
      t.versionId,
      t.track,
      t.position
    ),
  ]
);

export const faqs = pgTable("faqs", {
  id: uuid("id").defaultRandom().primaryKey(),
  schemeId: uuid("scheme_id")
    .notNull()
    .references(() => schemes.id, { onDelete: "cascade" }),
  versionId: uuid("version_id")
    .notNull()
    .references(() => schemeVersions.id, { onDelete: "cascade" }),
  question: jsonb("question").$type<LocalizedJson>().notNull(),
  answer: jsonb("answer").$type<LocalizedJson>().notNull(),
  sortOrder: integer("sort_order").notNull().default(0),
});
