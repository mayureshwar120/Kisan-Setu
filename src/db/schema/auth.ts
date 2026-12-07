import {
  boolean,
  index,
  integer,
  jsonb,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
  varchar,
} from "drizzle-orm/pg-core";
import { authProviderEnum, otpChannelEnum, otpPurposeEnum } from "./enums";
import type {
  ApplicationEvent,
  DocumentCheckStatus,
  FarmerWizardProfile,
  LocalizedString,
} from "@/types/domain";

export interface NotificationPrefsRecord {
  inApp: boolean;
  sms: boolean;
  quietHours: boolean;
  frequency: "IMMEDIATE" | "WEEKLY";
}

export interface UserConsentsRecord {
  eligibilityStorage: boolean;
  reminderAlerts: boolean;
  partnerCallback: boolean;
}

export const users = pgTable(
  "users",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    displayName: varchar("display_name", { length: 120 }),
    email: varchar("email", { length: 255 }),
    emailVerified: boolean("email_verified").notNull().default(false),
    emailVerifiedAt: timestamp("email_verified_at", { withTimezone: true }),
    phoneE164: varchar("phone_e164", { length: 24 }),
    phoneVerified: boolean("phone_verified").notNull().default(false),
    phoneVerifiedAt: timestamp("phone_verified_at", { withTimezone: true }),
    avatarUrl: text("avatar_url"),
    role: varchar("role", { length: 32 }).notNull().default("FARMER"),
    isActive: boolean("is_active").notNull().default(true),
    lastLoginAt: timestamp("last_login_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [
    uniqueIndex("users_email_uq").on(t.email),
    uniqueIndex("users_phone_e164_uq").on(t.phoneE164),
  ]
);

export const authIdentities = pgTable(
  "auth_identities",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    provider: authProviderEnum("provider").notNull(),
    providerSubject: varchar("provider_subject", { length: 255 }).notNull(),
    verifiedEmail: varchar("verified_email", { length: 255 }),
    verifiedPhoneE164: varchar("verified_phone_e164", { length: 24 }),
    emailVerified: boolean("email_verified").notNull().default(false),
    phoneVerified: boolean("phone_verified").notNull().default(false),
    metadata: jsonb("metadata").$type<Record<string, unknown>>().notNull().default({}),
    lastUsedAt: timestamp("last_used_at", { withTimezone: true }).defaultNow().notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [
    uniqueIndex("auth_identities_provider_sub_uq").on(t.provider, t.providerSubject),
    uniqueIndex("auth_identities_user_provider_uq").on(t.userId, t.provider),
  ]
);

export const otpChallenges = pgTable(
  "otp_challenges",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    channel: otpChannelEnum("channel").notNull(),
    purpose: otpPurposeEnum("purpose").notNull().default("LOGIN"),
    target: varchar("target", { length: 255 }).notNull(),
    userId: uuid("user_id").references(() => users.id, { onDelete: "cascade" }),
    codeHash: varchar("code_hash", { length: 128 }).notNull(),
    salt: varchar("salt", { length: 64 }).notNull(),
    attempts: integer("attempts").notNull().default(0),
    maxAttempts: integer("max_attempts").notNull().default(5),
    requestIp: varchar("request_ip", { length: 64 }),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    consumedAt: timestamp("consumed_at", { withTimezone: true }),
    invalidatedAt: timestamp("invalidated_at", { withTimezone: true }),
    resendAvailableAt: timestamp("resend_available_at", { withTimezone: true }).notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [
    index("otp_challenges_lookup_idx").on(
      t.channel,
      t.purpose,
      t.target,
      t.createdAt
    ),
  ]
);

export const authRateLimits = pgTable(
  "auth_rate_limits",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    bucketKey: varchar("bucket_key", { length: 255 }).notNull(),
    windowStart: timestamp("window_start", { withTimezone: true }).notNull(),
    count: integer("count").notNull().default(0),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [uniqueIndex("auth_rate_limits_bucket_uq").on(t.bucketKey)]
);

export const userSessions = pgTable(
  "user_sessions",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    tokenHash: varchar("token_hash", { length: 128 }).notNull(),
    authMethod: authProviderEnum("auth_method").notNull(),
    ipAddress: varchar("ip_address", { length: 64 }),
    userAgent: text("user_agent"),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    revokedAt: timestamp("revoked_at", { withTimezone: true }),
    lastSeenAt: timestamp("last_seen_at", { withTimezone: true }).defaultNow().notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [
    uniqueIndex("user_sessions_token_hash_uq").on(t.tokenHash),
    index("user_sessions_user_idx").on(t.userId),
    index("user_sessions_expires_idx").on(t.expiresAt),
  ]
);

export const userProfiles = pgTable("user_profiles", {
  userId: uuid("user_id")
    .primaryKey()
    .references(() => users.id, { onDelete: "cascade" }),
  locale: varchar("locale", { length: 8 }).notNull().default("en"),
  outdoorMode: boolean("outdoor_mode").notNull().default(false),
  selectedStateCode: varchar("selected_state_code", { length: 8 }).notNull().default("MH"),
  wizardProfile: jsonb("wizard_profile")
    .$type<FarmerWizardProfile>()
    .notNull()
    .default({ activities: [] }),
  documentStatuses: jsonb("document_statuses")
    .$type<Record<string, Record<string, DocumentCheckStatus>>>()
    .notNull()
    .default({}),
  notificationPrefs: jsonb("notification_prefs")
    .$type<NotificationPrefsRecord>()
    .notNull()
    .default({
      inApp: true,
      sms: false,
      quietHours: true,
      frequency: "IMMEDIATE",
    }),
  consents: jsonb("consents")
    .$type<UserConsentsRecord>()
    .notNull()
    .default({
      eligibilityStorage: true,
      reminderAlerts: true,
      partnerCallback: false,
    }),
  updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
});

export const savedSchemes = pgTable(
  "saved_schemes",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    schemeId: varchar("scheme_id", { length: 128 }).notNull(),
    schemeSlug: varchar("scheme_slug", { length: 160 }),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [uniqueIndex("saved_schemes_user_scheme_uq").on(t.userId, t.schemeId)]
);

export const recentlyViewedSchemes = pgTable(
  "recently_viewed_schemes",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    schemeId: varchar("scheme_id", { length: 128 }).notNull(),
    schemeSlug: varchar("scheme_slug", { length: 160 }).notNull(),
    schemeName: jsonb("scheme_name").$type<LocalizedString>().notNull(),
    viewedAt: timestamp("viewed_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [uniqueIndex("recently_viewed_user_scheme_uq").on(t.userId, t.schemeId)]
);

export const eligibilityHistory = pgTable(
  "eligibility_history",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    profileSnapshot: jsonb("profile_snapshot").$type<FarmerWizardProfile>().notNull(),
    rulesetVersion: varchar("ruleset_version", { length: 48 }).notNull(),
    summaryCounts: jsonb("summary_counts").$type<Record<string, number>>().notNull(),
    matchedSchemeSlugs: jsonb("matched_scheme_slugs")
      .$type<string[]>()
      .notNull()
      .default([]),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [index("eligibility_history_user_created_idx").on(t.userId, t.createdAt)]
);

export const trackedApplications = pgTable(
  "tracked_applications",
  {
    id: varchar("id", { length: 128 }).primaryKey(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    schemeId: varchar("scheme_id", { length: 128 }).notNull(),
    schemeSlug: varchar("scheme_slug", { length: 160 }).notNull(),
    schemeName: jsonb("scheme_name").$type<LocalizedString>().notNull(),
    stage: varchar("stage", { length: 32 }).notNull(),
    referenceNo: varchar("reference_no", { length: 128 }),
    appliedOn: varchar("applied_on", { length: 32 }),
    nextAction: text("next_action").notNull(),
    notes: text("notes"),
    rejectionReason: varchar("rejection_reason", { length: 64 }),
    proofAttachmentName: varchar("proof_attachment_name", { length: 255 }),
    events: jsonb("events").$type<ApplicationEvent[]>().notNull().default([]),
    updatedAt: varchar("updated_at", { length: 32 }).notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [index("tracked_applications_user_idx").on(t.userId)]
);

export const userReminders = pgTable(
  "user_reminders",
  {
    id: varchar("id", { length: 128 }).primaryKey(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    title: text("title").notNull(),
    schemeId: varchar("scheme_id", { length: 128 }),
    schemeName: text("scheme_name"),
    dueDate: varchar("due_date", { length: 32 }).notNull(),
    type: varchar("type", { length: 32 }).notNull(),
    channel: varchar("channel", { length: 16 }).notNull(),
    completed: boolean("completed").notNull().default(false),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [index("user_reminders_user_idx").on(t.userId)]
);

export const adminTotpCredentials = pgTable("admin_totp_credentials", {
  userId: uuid("user_id")
    .primaryKey()
    .references(() => users.id, { onDelete: "cascade" }),
  encryptedSecret: text("encrypted_secret").notNull(),
  totpEnabled: boolean("totp_enabled").notNull().default(false),
  enrolledBy: varchar("enrolled_by", { length: 120 }),
  enrolledAt: timestamp("enrolled_at", { withTimezone: true }).defaultNow().notNull(),
  confirmedAt: timestamp("confirmed_at", { withTimezone: true }),
  lastUsedStep: integer("last_used_step"),
  failedAttempts: integer("failed_attempts").notNull().default(0),
  lockedUntil: timestamp("locked_until", { withTimezone: true }),
  lastUsedAt: timestamp("last_used_at", { withTimezone: true }),
  updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
});

export const adminRecoveryCodes = pgTable(
  "admin_recovery_codes",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    codeHash: varchar("code_hash", { length: 128 }).notNull(),
    salt: varchar("salt", { length: 64 }).notNull(),
    usedAt: timestamp("used_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [index("admin_recovery_codes_user_used_idx").on(t.userId, t.usedAt)]
);

export const adminAuthEvents = pgTable(
  "admin_auth_events",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    userId: uuid("user_id").references(() => users.id, { onDelete: "set null" }),
    email: varchar("email", { length: 255 }),
    eventType: varchar("event_type", { length: 64 }).notNull(),
    ipAddress: varchar("ip_address", { length: 64 }),
    userAgent: text("user_agent"),
    summary: text("summary"),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [index("admin_auth_events_user_created_idx").on(t.userId, t.createdAt)]
);
