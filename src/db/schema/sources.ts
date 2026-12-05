import {
  boolean,
  date,
  index,
  integer,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
  varchar,
} from "drizzle-orm/pg-core";
import {
  citationEntityEnum,
  coverageStatusEnum,
  linkHealthEnum,
  sourceKindEnum,
  triageStateEnum,
} from "./enums";
import { states } from "./reference";

export const officialLinks = pgTable(
  "official_links",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    url: text("url").notNull(),
    domain: varchar("domain", { length: 160 }).notNull(),
    allowlisted: boolean("allowlisted").notNull().default(false),
    lastCheckedAt: timestamp("last_checked_at", { withTimezone: true }),
    httpStatus: integer("http_status"),
    health: linkHealthEnum("health").notNull().default("OK"),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [uniqueIndex("official_links_url_uq").on(t.url)]
);

export const sources = pgTable("sources", {
  id: uuid("id").defaultRandom().primaryKey(),
  title: text("title").notNull(),
  publisher: text("publisher").notNull(),
  kind: sourceKindEnum("kind").notNull(),
  sourceSystem: varchar("source_system", { length: 48 }),
  url: text("url").notNull(),
  docRef: varchar("doc_ref", { length: 128 }),
  publishedAt: timestamp("published_at", { withTimezone: true }),
  retrievedAt: timestamp("retrieved_at", { withTimezone: true }).notNull(),
  contentHash: varchar("content_hash", { length: 128 }),
  archiveUri: text("archive_uri"),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
});

export const citations = pgTable(
  "citations",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    entityType: citationEntityEnum("entity_type").notNull(),
    entityId: uuid("entity_id").notNull(),
    sourceId: uuid("source_id")
      .notNull()
      .references(() => sources.id, { onDelete: "restrict" }),
    locator: text("locator"),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [index("citations_entity_idx").on(t.entityType, t.entityId)]
);

export const sourceChanges = pgTable("source_changes", {
  id: uuid("id").defaultRandom().primaryKey(),
  sourceId: uuid("source_id")
    .notNull()
    .references(() => sources.id, { onDelete: "cascade" }),
  detectedAt: timestamp("detected_at", { withTimezone: true }).defaultNow().notNull(),
  previousHash: varchar("previous_hash", { length: 128 }),
  newHash: varchar("new_hash", { length: 128 }),
  diffSummary: text("diff_summary"),
  diffUri: text("diff_uri"),
  triageState: triageStateEnum("triage_state").notNull().default("NEW"),
  assessedBy: text("assessed_by"),
});

export const coverageSnapshots = pgTable(
  "coverage_snapshots",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    snapshotDate: date("snapshot_date").notNull(),
    stateCode: varchar("state_code", { length: 8 })
      .notNull()
      .references(() => states.code, { onDelete: "cascade" }),
    inventoryCount: integer("inventory_count").notNull().default(0),
    verifiedCount: integer("verified_count").notNull().default(0),
    underReviewCount: integer("under_review_count").notNull().default(0),
    staleCount: integer("stale_count").notNull().default(0),
    unverifiedCount: integer("unverified_count").notNull().default(0),
    coverageStatus: coverageStatusEnum("coverage_status")
      .notNull()
      .default("NOT_STARTED"),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [
    uniqueIndex("coverage_snapshots_date_state_uq").on(t.snapshotDate, t.stateCode),
  ]
);
