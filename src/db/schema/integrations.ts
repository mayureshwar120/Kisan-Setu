import {
  integer,
  jsonb,
  pgEnum,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
  varchar,
} from "drizzle-orm/pg-core";
import { schemes, schemeVersions } from "./schemes";
import { sources } from "./sources";

export const externalSourceSystemEnum = pgEnum("external_source_system", [
  "MYSCHEME",
  "MAHARASHTRA_GR",
  "DATA_GOV_IN",
  "API_SETU",
  "MANUAL",
]);

export const syncRunStatusEnum = pgEnum("sync_run_status", [
  "RUNNING",
  "COMPLETED",
  "PARTIAL",
  "FAILED",
  "DRY_RUN",
]);

export const importActionEnum = pgEnum("import_action", [
  "CREATED_UNVERIFIED",
  "NEW_VERSION_UNVERIFIED",
  "UNCHANGED_SKIPPED",
  "DUPLICATE_FLAGGED",
  "FAILED",
]);

export const syncRuns = pgTable("sync_runs", {
  id: uuid("id").defaultRandom().primaryKey(),
  sourceSystem: externalSourceSystemEnum("source_system").notNull(),
  status: syncRunStatusEnum("status").notNull().default("RUNNING"),
  mode: varchar("mode", { length: 24 }).notNull().default("IMPORT"),
  triggeredBy: varchar("triggered_by", { length: 120 }).notNull(),
  fetchedCount: integer("fetched_count").notNull().default(0),
  createdCount: integer("created_count").notNull().default(0),
  updatedCount: integer("updated_count").notNull().default(0),
  skippedCount: integer("skipped_count").notNull().default(0),
  duplicateCount: integer("duplicate_count").notNull().default(0),
  errorCount: integer("error_count").notNull().default(0),
  summary: jsonb("summary").$type<Record<string, unknown>>().notNull().default({}),
  errorMessage: text("error_message"),
  startedAt: timestamp("started_at", { withTimezone: true }).defaultNow().notNull(),
  finishedAt: timestamp("finished_at", { withTimezone: true }),
});

export const externalSchemeRecords = pgTable(
  "external_scheme_records",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    sourceSystem: externalSourceSystemEnum("source_system").notNull(),
    externalSchemeId: varchar("external_scheme_id", { length: 192 }).notNull(),
    sourceUrl: text("source_url").notNull(),
    normalizedName: text("normalized_name").notNull(),
    schemeId: uuid("scheme_id")
      .notNull()
      .references(() => schemes.id, { onDelete: "cascade" }),
    latestVersionId: uuid("latest_version_id").references(
      () => schemeVersions.id,
      { onDelete: "set null" }
    ),
    latestContentHash: varchar("latest_content_hash", { length: 128 }).notNull(),
    sourcePublishedAt: timestamp("source_published_at", { withTimezone: true }),
    retrievedAt: timestamp("retrieved_at", { withTimezone: true }).notNull(),
    lastSyncedAt: timestamp("last_synced_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
    rawPayload: jsonb("raw_payload").$type<Record<string, unknown>>().notNull(),
    provenance: jsonb("provenance").$type<Record<string, unknown>>().notNull(),
  },
  (t) => [
    uniqueIndex("external_scheme_records_sys_ext_uq").on(
      t.sourceSystem,
      t.externalSchemeId
    ),
  ]
);

export const importAuditItems = pgTable("import_audit_items", {
  id: uuid("id").defaultRandom().primaryKey(),
  syncRunId: uuid("sync_run_id")
    .notNull()
    .references(() => syncRuns.id, { onDelete: "cascade" }),
  sourceId: uuid("source_id").references(() => sources.id, {
    onDelete: "set null",
  }),
  externalSchemeRecordId: uuid("external_scheme_record_id").references(
    () => externalSchemeRecords.id,
    { onDelete: "set null" }
  ),
  schemeId: uuid("scheme_id").references(() => schemes.id, {
    onDelete: "set null",
  }),
  versionId: uuid("version_id").references(() => schemeVersions.id, {
    onDelete: "set null",
  }),
  externalSchemeId: varchar("external_scheme_id", { length: 192 }).notNull(),
  action: importActionEnum("action").notNull(),
  duplicateMatches: jsonb("duplicate_matches")
    .$type<Record<string, unknown>[]>()
    .notNull()
    .default([]),
  diffSummary: text("diff_summary"),
  errorMessage: text("error_message"),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
});
