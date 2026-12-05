import {
  integer,
  jsonb,
  pgTable,
  smallint,
  text,
  timestamp,
  uniqueIndex,
  uuid,
  varchar,
} from "drizzle-orm/pg-core";
import { coverageStatusEnum, schemeLevelEnum, stateTypeEnum } from "./enums";

export interface LocalizedJson {
  en: string;
  hi: string;
  mr: string;
}

export const states = pgTable(
  "states",
  {
    code: varchar("code", { length: 8 }).primaryKey(),
    lgdCode: varchar("lgd_code", { length: 16 }).notNull(),
    nameEn: text("name_en").notNull(),
    nameHi: text("name_hi").notNull(),
    nameMr: text("name_mr").notNull(),
    type: stateTypeEnum("type").notNull(),
    wave: smallint("wave").notNull().default(3),
    coverageStatus: coverageStatusEnum("coverage_status")
      .notNull()
      .default("NOT_STARTED"),
    defaultLangs: jsonb("default_langs").$type<string[]>().notNull().default(["en", "hi"]),
    officialPortalUrl: text("official_portal_url").notNull(),
    helplineNumber: varchar("helpline_number", { length: 48 }).notNull(),
    helplineVerifiedAt: timestamp("helpline_verified_at", { withTimezone: true }),
    lastFullReviewAt: timestamp("last_full_review_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [uniqueIndex("states_lgd_code_uq").on(t.lgdCode)]
);

export const districts = pgTable(
  "districts",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    code: varchar("code", { length: 24 }).notNull(),
    lgdCode: varchar("lgd_code", { length: 16 }).notNull(),
    stateCode: varchar("state_code", { length: 8 })
      .notNull()
      .references(() => states.code, { onDelete: "cascade" }),
    nameEn: text("name_en").notNull(),
    nameHi: text("name_hi").notNull(),
    nameMr: text("name_mr").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [
    uniqueIndex("districts_code_uq").on(t.code),
    uniqueIndex("districts_lgd_code_uq").on(t.lgdCode),
  ]
);

export const departments = pgTable(
  "departments",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    slug: varchar("slug", { length: 96 }).notNull(),
    nameEn: text("name_en").notNull(),
    nameHi: text("name_hi").notNull(),
    nameMr: text("name_mr").notNull(),
    level: schemeLevelEnum("level").notNull(),
    stateCode: varchar("state_code", { length: 8 }).references(() => states.code, {
      onDelete: "set null",
    }),
    officialDomain: varchar("official_domain", { length: 128 }).notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [uniqueIndex("departments_slug_uq").on(t.slug)]
);

export const sectors = pgTable(
  "sectors",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    slug: varchar("slug", { length: 64 }).notNull(),
    nameEn: text("name_en").notNull(),
    nameHi: text("name_hi").notNull(),
    nameMr: text("name_mr").notNull(),
    descriptionEn: text("description_en").notNull(),
    sortOrder: integer("sort_order").notNull().default(0),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [uniqueIndex("sectors_slug_uq").on(t.slug)]
);

export const documentTypes = pgTable(
  "document_types",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    slug: varchar("slug", { length: 80 }).notNull(),
    nameEn: text("name_en").notNull(),
    nameHi: text("name_hi").notNull(),
    nameMr: text("name_mr").notNull(),
    descriptionEn: text("description_en").notNull(),
    descriptionHi: text("description_hi").notNull(),
    descriptionMr: text("description_mr").notNull(),
    whereToGetEn: text("where_to_get_en").notNull(),
    whereToGetHi: text("where_to_get_hi").notNull(),
    whereToGetMr: text("where_to_get_mr").notNull(),
    typicalTime: text("typical_time").notNull(),
    typicalCost: text("typical_cost").notNull(),
    validity: text("validity").notNull(),
    commonMistakes: jsonb("common_mistakes").$type<LocalizedJson[]>().notNull().default([]),
    iconName: varchar("icon_name", { length: 48 }).notNull().default("FileText"),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [uniqueIndex("document_types_slug_uq").on(t.slug)]
);
