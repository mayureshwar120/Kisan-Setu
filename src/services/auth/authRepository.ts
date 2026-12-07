import { and, desc, eq, gt, isNull, lt, or, sql } from "drizzle-orm";
import type { NodePgDatabase } from "drizzle-orm/node-postgres";
import { getDb, schema } from "@/db";
import {
  adminAuthEvents,
  adminRecoveryCodes,
  adminTotpCredentials,
  authIdentities,
  authRateLimits,
  eligibilityHistory,
  otpChallenges,
  recentlyViewedSchemes,
  savedSchemes,
  trackedApplications,
  userProfiles,
  userReminders,
  users,
  userSessions,
  type NotificationPrefsRecord,
  type UserConsentsRecord,
} from "@/db/schema";
import type {
  AuthProviderType,
  DocumentCheckStatus,
  EligibilityHistoryEntry,
  FarmerReminder,
  FarmerWizardProfile,
  LocaleCode,
  LocalizedString,
  RecentlyViewedSchemeEntry,
  TrackedApplication,
  UserDataSyncPayload,
} from "@/types/domain";

export interface UserRecord {
  id: string;
  displayName: string | null;
  email: string | null;
  emailVerified: boolean;
  emailVerifiedAt: Date | null;
  phoneE164: string | null;
  phoneVerified: boolean;
  phoneVerifiedAt: Date | null;
  avatarUrl: string | null;
  role: string;
  isActive: boolean;
  lastLoginAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

export interface AuthIdentityRecord {
  id: string;
  userId: string;
  provider: AuthProviderType;
  providerSubject: string;
  verifiedEmail: string | null;
  verifiedPhoneE164: string | null;
  emailVerified: boolean;
  phoneVerified: boolean;
  metadata: Record<string, unknown>;
  lastUsedAt: Date;
  createdAt: Date;
}

export interface OtpChallengeRecord {
  id: string;
  channel: "EMAIL" | "SMS";
  purpose: "LOGIN" | "LINK_EMAIL" | "LINK_MOBILE";
  target: string;
  userId: string | null;
  codeHash: string;
  salt: string;
  attempts: number;
  maxAttempts: number;
  requestIp: string | null;
  expiresAt: Date;
  consumedAt: Date | null;
  invalidatedAt: Date | null;
  resendAvailableAt: Date;
  createdAt: Date;
}

export interface UserSessionRecord {
  id: string;
  userId: string;
  tokenHash: string;
  authMethod: AuthProviderType;
  ipAddress: string | null;
  userAgent: string | null;
  expiresAt: Date;
  revokedAt: Date | null;
  lastSeenAt: Date;
  createdAt: Date;
}

export interface AdminTotpCredentialRecord {
  userId: string;
  encryptedSecret: string;
  totpEnabled: boolean;
  enrolledBy: string | null;
  enrolledAt: Date;
  confirmedAt: Date | null;
  lastUsedStep: number | null;
  failedAttempts: number;
  lockedUntil: Date | null;
  lastUsedAt: Date | null;
  updatedAt: Date;
}

export interface AdminRecoveryCodeRecord {
  id: string;
  userId: string;
  codeHash: string;
  salt: string;
  usedAt: Date | null;
  createdAt: Date;
}

export interface UserProfileDataRecord {
  userId: string;
  locale: LocaleCode;
  outdoorMode: boolean;
  selectedStateCode: string;
  wizardProfile: FarmerWizardProfile;
  documentStatuses: Record<string, Record<string, DocumentCheckStatus>>;
  notificationPrefs: NotificationPrefsRecord;
  consents: UserConsentsRecord;
  updatedAt: Date;
}

export interface AuthRepository {
  // Rate limiting
  consumeRateLimit(
    bucketKey: string,
    limit: number,
    windowMs: number,
    now: Date
  ): Promise<{ allowed: boolean; remaining: number; retryAfterSeconds: number }>;

  // OTP challenges
  getLatestActiveOtpChallenge(params: {
    channel: "EMAIL" | "SMS";
    purpose: "LOGIN" | "LINK_EMAIL" | "LINK_MOBILE";
    target: string;
  }): Promise<OtpChallengeRecord | null>;
  invalidateActiveOtpChallenges(params: {
    channel: "EMAIL" | "SMS";
    purpose: "LOGIN" | "LINK_EMAIL" | "LINK_MOBILE";
    target: string;
    now: Date;
  }): Promise<void>;
  createOtpChallenge(input: {
    channel: "EMAIL" | "SMS";
    purpose: "LOGIN" | "LINK_EMAIL" | "LINK_MOBILE";
    target: string;
    userId: string | null;
    codeHash: string;
    salt: string;
    maxAttempts: number;
    requestIp: string | null;
    expiresAt: Date;
    resendAvailableAt: Date;
  }): Promise<OtpChallengeRecord>;
  incrementOtpAttempts(challengeId: string, now: Date): Promise<OtpChallengeRecord | null>;
  consumeOtpChallenge(challengeId: string, now: Date): Promise<boolean>;

  // Users & Identities
  findUserById(userId: string): Promise<UserRecord | null>;
  findUserByEmail(email: string): Promise<UserRecord | null>;
  findUserByVerifiedEmail(email: string): Promise<UserRecord | null>;
  findUserByVerifiedPhone(phoneE164: string): Promise<UserRecord | null>;
  findIdentity(
    provider: AuthProviderType,
    providerSubject: string
  ): Promise<AuthIdentityRecord | null>;
  listIdentitiesForUser(userId: string): Promise<AuthIdentityRecord[]>;
  createUser(input: {
    displayName?: string | null;
    email?: string | null;
    emailVerified?: boolean;
    phoneE164?: string | null;
    phoneVerified?: boolean;
    avatarUrl?: string | null;
    now: Date;
  }): Promise<UserRecord>;
  createStaffUser(input: {
    email: string;
    displayName?: string | null;
    role: string;
    now: Date;
  }): Promise<UserRecord>;
  updateUser(
    userId: string,
    patch: Partial<{
      displayName: string | null;
      email: string | null;
      emailVerified: boolean;
      emailVerifiedAt: Date | null;
      phoneE164: string | null;
      phoneVerified: boolean;
      phoneVerifiedAt: Date | null;
      avatarUrl: string | null;
      lastLoginAt: Date;
    }>,
    now: Date
  ): Promise<UserRecord>;
  updateStaffUserMetadata(
    userId: string,
    patch: Partial<{
      role: string;
      displayName: string | null;
      emailVerified: boolean;
      emailVerifiedAt: Date | null;
      isActive: boolean;
    }>,
    now: Date
  ): Promise<UserRecord>;

  // Admin TOTP & Recovery Codes
  getAdminTotpCredential(userId: string): Promise<AdminTotpCredentialRecord | null>;
  upsertPendingAdminTotpCredential(input: {
    userId: string;
    encryptedSecret: string;
    enrolledBy: string | null;
    now: Date;
  }): Promise<AdminTotpCredentialRecord>;
  confirmAdminTotpEnrollment(input: {
    userId: string;
    matchedStep: number;
    now: Date;
  }): Promise<boolean>;
  consumeAdminTotpStep(input: {
    userId: string;
    matchedStep: number;
    now: Date;
  }): Promise<boolean>;
  recordAdminTotpFailure(input: {
    userId: string;
    now: Date;
    maxFailures: number;
    lockDurationMs: number;
  }): Promise<{ failedAttempts: number; lockedUntil: Date | null }>;
  resetAdminTotpFailures(userId: string, now: Date): Promise<void>;
  replaceAdminRecoveryCodes(
    userId: string,
    codes: { codeHash: string; salt: string }[],
    now: Date
  ): Promise<void>;
  listUnusedAdminRecoveryCodes(userId: string): Promise<AdminRecoveryCodeRecord[]>;
  consumeAdminRecoveryCode(codeId: string, now: Date): Promise<boolean>;
  recordAdminAuthEvent(input: {
    userId: string | null;
    email: string | null;
    eventType: string;
    ipAddress: string | null;
    userAgent: string | null;
    summary: string | null;
    now: Date;
  }): Promise<void>;
  upsertIdentity(input: {
    userId: string;
    provider: AuthProviderType;
    providerSubject: string;
    verifiedEmail?: string | null;
    verifiedPhoneE164?: string | null;
    emailVerified?: boolean;
    phoneVerified?: boolean;
    metadata?: Record<string, unknown>;
    now: Date;
  }): Promise<AuthIdentityRecord>;

  // Sessions
  createSession(input: {
    userId: string;
    tokenHash: string;
    authMethod: AuthProviderType;
    ipAddress: string | null;
    userAgent: string | null;
    expiresAt: Date;
  }): Promise<UserSessionRecord>;
  findValidSessionByTokenHash(
    tokenHash: string,
    now: Date
  ): Promise<{ session: UserSessionRecord; user: UserRecord } | null>;
  revokeSessionByTokenHash(tokenHash: string, now: Date): Promise<void>;

  // User-owned personal data
  getUserData(userId: string): Promise<UserDataSyncPayload>;
  saveUserPreferences(
    userId: string,
    patch: Partial<{
      locale: LocaleCode;
      outdoorMode: boolean;
      selectedStateCode: string;
      wizardProfile: FarmerWizardProfile;
      documentStatuses: Record<string, Record<string, DocumentCheckStatus>>;
      notificationPrefs: NotificationPrefsRecord;
      consents: UserConsentsRecord;
    }>,
    now: Date
  ): Promise<UserProfileDataRecord>;
  toggleSavedScheme(
    userId: string,
    schemeId: string,
    schemeSlug?: string
  ): Promise<{ saved: boolean; savedSchemeIds: string[] }>;
  recordRecentlyViewed(
    userId: string,
    entry: {
      schemeId: string;
      schemeSlug: string;
      schemeName: LocalizedString;
    },
    now: Date
  ): Promise<RecentlyViewedSchemeEntry[]>;
  addEligibilityHistory(
    userId: string,
    entry: {
      profileSnapshot: FarmerWizardProfile;
      rulesetVersion: string;
      summaryCounts: Record<string, number>;
      matchedSchemeSlugs: string[];
    },
    now: Date
  ): Promise<EligibilityHistoryEntry>;
  upsertTrackedApplication(
    userId: string,
    app: TrackedApplication
  ): Promise<TrackedApplication>;
  getTrackedApplicationById(
    userId: string,
    appId: string
  ): Promise<TrackedApplication | null>;
  upsertReminder(userId: string, rem: FarmerReminder): Promise<FarmerReminder>;
  toggleReminderCompleted(
    userId: string,
    reminderId: string
  ): Promise<FarmerReminder | null>;
  deleteReminder(userId: string, reminderId: string): Promise<boolean>;
  deleteUserAccount(userId: string): Promise<void>;
}

const DEFAULT_NOTIFICATION_PREFS: NotificationPrefsRecord = {
  inApp: true,
  sms: false,
  quietHours: true,
  frequency: "IMMEDIATE",
};

const DEFAULT_CONSENTS: UserConsentsRecord = {
  eligibilityStorage: true,
  reminderAlerts: true,
  partnerCallback: false,
};

export class DrizzleAuthRepository implements AuthRepository {
  private readonly getDatabase: () => NodePgDatabase<typeof schema>;

  constructor(getDatabase: () => NodePgDatabase<typeof schema> = getDb) {
    this.getDatabase = getDatabase;
  }

  async consumeRateLimit(
    bucketKey: string,
    limit: number,
    windowMs: number,
    now: Date
  ): Promise<{ allowed: boolean; remaining: number; retryAfterSeconds: number }> {
    const db = this.getDatabase();
    return db.transaction(async (tx) => {
      const existing = await tx
        .select()
        .from(authRateLimits)
        .where(eq(authRateLimits.bucketKey, bucketKey))
        .limit(1);

      const row = existing[0];
      if (!row || now.getTime() - row.windowStart.getTime() >= windowMs) {
        if (row) {
          await tx
            .update(authRateLimits)
            .set({ windowStart: now, count: 1, updatedAt: now })
            .where(eq(authRateLimits.id, row.id));
        } else {
          await tx
            .insert(authRateLimits)
            .values({
              bucketKey,
              windowStart: now,
              count: 1,
              updatedAt: now,
            })
            .onConflictDoUpdate({
              target: authRateLimits.bucketKey,
              set: { windowStart: now, count: 1, updatedAt: now },
            });
        }
        return {
          allowed: true,
          remaining: Math.max(0, limit - 1),
          retryAfterSeconds: 0,
        };
      }

      if (row.count >= limit) {
        const retryAfterMs = Math.max(
          1000,
          row.windowStart.getTime() + windowMs - now.getTime()
        );
        return {
          allowed: false,
          remaining: 0,
          retryAfterSeconds: Math.ceil(retryAfterMs / 1000),
        };
      }

      const nextCount = row.count + 1;
      await tx
        .update(authRateLimits)
        .set({ count: nextCount, updatedAt: now })
        .where(eq(authRateLimits.id, row.id));

      return {
        allowed: true,
        remaining: Math.max(0, limit - nextCount),
        retryAfterSeconds: 0,
      };
    });
  }

  async getLatestActiveOtpChallenge(params: {
    channel: "EMAIL" | "SMS";
    purpose: "LOGIN" | "LINK_EMAIL" | "LINK_MOBILE";
    target: string;
  }): Promise<OtpChallengeRecord | null> {
    const db = this.getDatabase();
    const rows = await db
      .select()
      .from(otpChallenges)
      .where(
        and(
          eq(otpChallenges.channel, params.channel),
          eq(otpChallenges.purpose, params.purpose),
          eq(otpChallenges.target, params.target),
          isNull(otpChallenges.consumedAt),
          isNull(otpChallenges.invalidatedAt)
        )
      )
      .orderBy(desc(otpChallenges.createdAt))
      .limit(1);

    return rows[0] ?? null;
  }

  async invalidateActiveOtpChallenges(params: {
    channel: "EMAIL" | "SMS";
    purpose: "LOGIN" | "LINK_EMAIL" | "LINK_MOBILE";
    target: string;
    now: Date;
  }): Promise<void> {
    const db = this.getDatabase();
    await db
      .update(otpChallenges)
      .set({ invalidatedAt: params.now })
      .where(
        and(
          eq(otpChallenges.channel, params.channel),
          eq(otpChallenges.purpose, params.purpose),
          eq(otpChallenges.target, params.target),
          isNull(otpChallenges.consumedAt),
          isNull(otpChallenges.invalidatedAt)
        )
      );
  }

  async createOtpChallenge(input: {
    channel: "EMAIL" | "SMS";
    purpose: "LOGIN" | "LINK_EMAIL" | "LINK_MOBILE";
    target: string;
    userId: string | null;
    codeHash: string;
    salt: string;
    maxAttempts: number;
    requestIp: string | null;
    expiresAt: Date;
    resendAvailableAt: Date;
  }): Promise<OtpChallengeRecord> {
    const db = this.getDatabase();
    const [row] = await db
      .insert(otpChallenges)
      .values({
        channel: input.channel,
        purpose: input.purpose,
        target: input.target,
        userId: input.userId,
        codeHash: input.codeHash,
        salt: input.salt,
        maxAttempts: input.maxAttempts,
        requestIp: input.requestIp,
        expiresAt: input.expiresAt,
        resendAvailableAt: input.resendAvailableAt,
      })
      .returning();
    if (!row) throw new Error("Failed to create OTP challenge");
    return row;
  }

  async incrementOtpAttempts(
    challengeId: string,
    now: Date
  ): Promise<OtpChallengeRecord | null> {
    const db = this.getDatabase();
    const [updated] = await db
      .update(otpChallenges)
      .set({
        attempts: sql`${otpChallenges.attempts} + 1`,
        invalidatedAt: sql`CASE WHEN ${otpChallenges.attempts} + 1 >= ${otpChallenges.maxAttempts} THEN ${now} ELSE ${otpChallenges.invalidatedAt} END`,
      })
      .where(eq(otpChallenges.id, challengeId))
      .returning();
    return updated ?? null;
  }

  async consumeOtpChallenge(challengeId: string, now: Date): Promise<boolean> {
    const db = this.getDatabase();
    const rows = await db
      .update(otpChallenges)
      .set({ consumedAt: now })
      .where(
        and(
          eq(otpChallenges.id, challengeId),
          isNull(otpChallenges.consumedAt),
          isNull(otpChallenges.invalidatedAt),
          gt(otpChallenges.expiresAt, now)
        )
      )
      .returning({ id: otpChallenges.id });
    return rows.length === 1;
  }

  async findUserById(userId: string): Promise<UserRecord | null> {
    const db = this.getDatabase();
    const [row] = await db
      .select()
      .from(users)
      .where(eq(users.id, userId))
      .limit(1);
    return row ?? null;
  }

  async findUserByEmail(email: string): Promise<UserRecord | null> {
    const db = this.getDatabase();
    const [row] = await db
      .select()
      .from(users)
      .where(eq(users.email, email))
      .limit(1);
    return row ?? null;
  }

  async findUserByVerifiedEmail(email: string): Promise<UserRecord | null> {
    const db = this.getDatabase();
    const [row] = await db
      .select()
      .from(users)
      .where(and(eq(users.email, email), eq(users.emailVerified, true)))
      .limit(1);
    return row ?? null;
  }

  async findUserByVerifiedPhone(phoneE164: string): Promise<UserRecord | null> {
    const db = this.getDatabase();
    const [row] = await db
      .select()
      .from(users)
      .where(and(eq(users.phoneE164, phoneE164), eq(users.phoneVerified, true)))
      .limit(1);
    return row ?? null;
  }

  async findIdentity(
    provider: AuthProviderType,
    providerSubject: string
  ): Promise<AuthIdentityRecord | null> {
    const db = this.getDatabase();
    const [row] = await db
      .select()
      .from(authIdentities)
      .where(
        and(
          eq(authIdentities.provider, provider),
          eq(authIdentities.providerSubject, providerSubject)
        )
      )
      .limit(1);
    return row ?? null;
  }

  async listIdentitiesForUser(userId: string): Promise<AuthIdentityRecord[]> {
    const db = this.getDatabase();
    return db
      .select()
      .from(authIdentities)
      .where(eq(authIdentities.userId, userId));
  }

  async createUser(input: {
    displayName?: string | null;
    email?: string | null;
    emailVerified?: boolean;
    phoneE164?: string | null;
    phoneVerified?: boolean;
    avatarUrl?: string | null;
    now: Date;
  }): Promise<UserRecord> {
    const db = this.getDatabase();
    const [row] = await db
      .insert(users)
      .values({
        displayName: input.displayName ?? null,
        email: input.email ?? null,
        emailVerified: input.emailVerified ?? false,
        emailVerifiedAt: input.emailVerified ? input.now : null,
        phoneE164: input.phoneE164 ?? null,
        phoneVerified: input.phoneVerified ?? false,
        phoneVerifiedAt: input.phoneVerified ? input.now : null,
        avatarUrl: input.avatarUrl ?? null,
        role: "FARMER",
        lastLoginAt: input.now,
        createdAt: input.now,
        updatedAt: input.now,
      })
      .returning();
    if (!row) throw new Error("Failed to create user");
    return row;
  }

  async updateUser(
    userId: string,
    patch: Partial<{
      displayName: string | null;
      email: string | null;
      emailVerified: boolean;
      emailVerifiedAt: Date | null;
      phoneE164: string | null;
      phoneVerified: boolean;
      phoneVerifiedAt: Date | null;
      avatarUrl: string | null;
      lastLoginAt: Date;
    }>,
    now: Date
  ): Promise<UserRecord> {
    const db = this.getDatabase();
    const [row] = await db
      .update(users)
      .set({
        ...patch,
        updatedAt: now,
      })
      .where(eq(users.id, userId))
      .returning();
    if (!row) throw new Error("User not found");
    return row;
  }

  async createStaffUser(input: {
    email: string;
    displayName?: string | null;
    role: string;
    now: Date;
  }): Promise<UserRecord> {
    const db = this.getDatabase();
    const [row] = await db
      .insert(users)
      .values({
        displayName: input.displayName ?? null,
        email: input.email,
        emailVerified: true,
        emailVerifiedAt: input.now,
        role: input.role,
        isActive: true,
        createdAt: input.now,
        updatedAt: input.now,
      })
      .returning();
    if (!row) throw new Error("Failed to create staff user");
    return row;
  }

  async updateStaffUserMetadata(
    userId: string,
    patch: Partial<{
      role: string;
      displayName: string | null;
      emailVerified: boolean;
      emailVerifiedAt: Date | null;
      isActive: boolean;
    }>,
    now: Date
  ): Promise<UserRecord> {
    const db = this.getDatabase();
    const [row] = await db
      .update(users)
      .set({
        ...patch,
        updatedAt: now,
      })
      .where(eq(users.id, userId))
      .returning();
    if (!row) throw new Error("Staff user not found");
    return row;
  }

  async getAdminTotpCredential(
    userId: string
  ): Promise<AdminTotpCredentialRecord | null> {
    const db = this.getDatabase();
    const [row] = await db
      .select()
      .from(adminTotpCredentials)
      .where(eq(adminTotpCredentials.userId, userId))
      .limit(1);
    return row ?? null;
  }

  async upsertPendingAdminTotpCredential(input: {
    userId: string;
    encryptedSecret: string;
    enrolledBy: string | null;
    now: Date;
  }): Promise<AdminTotpCredentialRecord> {
    const db = this.getDatabase();
    const [row] = await db
      .insert(adminTotpCredentials)
      .values({
        userId: input.userId,
        encryptedSecret: input.encryptedSecret,
        totpEnabled: false,
        enrolledBy: input.enrolledBy,
        enrolledAt: input.now,
        confirmedAt: null,
        lastUsedStep: null,
        failedAttempts: 0,
        lockedUntil: null,
        lastUsedAt: null,
        updatedAt: input.now,
      })
      .onConflictDoUpdate({
        target: adminTotpCredentials.userId,
        set: {
          encryptedSecret: input.encryptedSecret,
          totpEnabled: false,
          enrolledBy: input.enrolledBy,
          enrolledAt: input.now,
          confirmedAt: null,
          lastUsedStep: null,
          failedAttempts: 0,
          lockedUntil: null,
          lastUsedAt: null,
          updatedAt: input.now,
        },
      })
      .returning();
    if (!row) throw new Error("Failed to store admin TOTP credential");
    return row;
  }

  async confirmAdminTotpEnrollment(input: {
    userId: string;
    matchedStep: number;
    now: Date;
  }): Promise<boolean> {
    const db = this.getDatabase();
    const rows = await db
      .update(adminTotpCredentials)
      .set({
        totpEnabled: true,
        confirmedAt: input.now,
        lastUsedStep: input.matchedStep,
        failedAttempts: 0,
        lockedUntil: null,
        lastUsedAt: input.now,
        updatedAt: input.now,
      })
      .where(
        and(
          eq(adminTotpCredentials.userId, input.userId),
          eq(adminTotpCredentials.totpEnabled, false)
        )
      )
      .returning({ userId: adminTotpCredentials.userId });
    return rows.length === 1;
  }

  async consumeAdminTotpStep(input: {
    userId: string;
    matchedStep: number;
    now: Date;
  }): Promise<boolean> {
    const db = this.getDatabase();
    const rows = await db
      .update(adminTotpCredentials)
      .set({
        lastUsedStep: input.matchedStep,
        lastUsedAt: input.now,
        failedAttempts: 0,
        lockedUntil: null,
        updatedAt: input.now,
      })
      .where(
        and(
          eq(adminTotpCredentials.userId, input.userId),
          eq(adminTotpCredentials.totpEnabled, true),
          or(
            isNull(adminTotpCredentials.lastUsedStep),
            lt(adminTotpCredentials.lastUsedStep, input.matchedStep)
          )
        )
      )
      .returning({ userId: adminTotpCredentials.userId });
    return rows.length === 1;
  }

  async recordAdminTotpFailure(input: {
    userId: string;
    now: Date;
    maxFailures: number;
    lockDurationMs: number;
  }): Promise<{ failedAttempts: number; lockedUntil: Date | null }> {
    const db = this.getDatabase();
    return db.transaction(async (tx) => {
      const [cred] = await tx
        .select()
        .from(adminTotpCredentials)
        .where(eq(adminTotpCredentials.userId, input.userId))
        .limit(1);
      if (!cred) return { failedAttempts: 0, lockedUntil: null };
      const nextFailed =
        cred.lockedUntil && cred.lockedUntil <= input.now
          ? 1
          : cred.failedAttempts + 1;
      const lockedUntil =
        nextFailed >= input.maxFailures
          ? new Date(input.now.getTime() + input.lockDurationMs)
          : null;
      await tx
        .update(adminTotpCredentials)
        .set({
          failedAttempts: nextFailed,
          lockedUntil,
          updatedAt: input.now,
        })
        .where(eq(adminTotpCredentials.userId, input.userId));
      return { failedAttempts: nextFailed, lockedUntil };
    });
  }

  async resetAdminTotpFailures(userId: string, now: Date): Promise<void> {
    const db = this.getDatabase();
    await db
      .update(adminTotpCredentials)
      .set({
        failedAttempts: 0,
        lockedUntil: null,
        lastUsedAt: now,
        updatedAt: now,
      })
      .where(eq(adminTotpCredentials.userId, userId));
  }

  async replaceAdminRecoveryCodes(
    userId: string,
    codes: { codeHash: string; salt: string }[],
    now: Date
  ): Promise<void> {
    const db = this.getDatabase();
    await db.transaction(async (tx) => {
      await tx
        .delete(adminRecoveryCodes)
        .where(eq(adminRecoveryCodes.userId, userId));
      if (codes.length > 0) {
        await tx.insert(adminRecoveryCodes).values(
          codes.map((c) => ({
            userId,
            codeHash: c.codeHash,
            salt: c.salt,
            createdAt: now,
          }))
        );
      }
    });
  }

  async listUnusedAdminRecoveryCodes(
    userId: string
  ): Promise<AdminRecoveryCodeRecord[]> {
    const db = this.getDatabase();
    return db
      .select()
      .from(adminRecoveryCodes)
      .where(
        and(
          eq(adminRecoveryCodes.userId, userId),
          isNull(adminRecoveryCodes.usedAt)
        )
      );
  }

  async consumeAdminRecoveryCode(codeId: string, now: Date): Promise<boolean> {
    const db = this.getDatabase();
    const rows = await db
      .update(adminRecoveryCodes)
      .set({ usedAt: now })
      .where(
        and(
          eq(adminRecoveryCodes.id, codeId),
          isNull(adminRecoveryCodes.usedAt)
        )
      )
      .returning({ id: adminRecoveryCodes.id });
    return rows.length === 1;
  }

  async recordAdminAuthEvent(input: {
    userId: string | null;
    email: string | null;
    eventType: string;
    ipAddress: string | null;
    userAgent: string | null;
    summary: string | null;
    now: Date;
  }): Promise<void> {
    const db = this.getDatabase();
    await db.insert(adminAuthEvents).values({
      userId: input.userId,
      email: input.email,
      eventType: input.eventType,
      ipAddress: input.ipAddress,
      userAgent: input.userAgent,
      summary: input.summary,
      createdAt: input.now,
    });
  }

  async upsertIdentity(input: {
    userId: string;
    provider: AuthProviderType;
    providerSubject: string;
    verifiedEmail?: string | null;
    verifiedPhoneE164?: string | null;
    emailVerified?: boolean;
    phoneVerified?: boolean;
    metadata?: Record<string, unknown>;
    now: Date;
  }): Promise<AuthIdentityRecord> {
    const db = this.getDatabase();
    const existing = await db
      .select()
      .from(authIdentities)
      .where(
        and(
          eq(authIdentities.userId, input.userId),
          eq(authIdentities.provider, input.provider)
        )
      )
      .limit(1);

    if (existing[0]) {
      const [updated] = await db
        .update(authIdentities)
        .set({
          providerSubject: input.providerSubject,
          verifiedEmail: input.verifiedEmail ?? existing[0].verifiedEmail,
          verifiedPhoneE164:
            input.verifiedPhoneE164 ?? existing[0].verifiedPhoneE164,
          emailVerified: input.emailVerified ?? existing[0].emailVerified,
          phoneVerified: input.phoneVerified ?? existing[0].phoneVerified,
          metadata: input.metadata ?? existing[0].metadata,
          lastUsedAt: input.now,
        })
        .where(eq(authIdentities.id, existing[0].id))
        .returning();
      return updated!;
    }

    const [created] = await db
      .insert(authIdentities)
      .values({
        userId: input.userId,
        provider: input.provider,
        providerSubject: input.providerSubject,
        verifiedEmail: input.verifiedEmail ?? null,
        verifiedPhoneE164: input.verifiedPhoneE164 ?? null,
        emailVerified: input.emailVerified ?? false,
        phoneVerified: input.phoneVerified ?? false,
        metadata: input.metadata ?? {},
        lastUsedAt: input.now,
        createdAt: input.now,
      })
      .returning();
    if (!created) throw new Error("Failed to insert auth identity");
    return created;
  }

  async createSession(input: {
    userId: string;
    tokenHash: string;
    authMethod: AuthProviderType;
    ipAddress: string | null;
    userAgent: string | null;
    expiresAt: Date;
  }): Promise<UserSessionRecord> {
    const db = this.getDatabase();
    const [row] = await db
      .insert(userSessions)
      .values({
        userId: input.userId,
        tokenHash: input.tokenHash,
        authMethod: input.authMethod,
        ipAddress: input.ipAddress,
        userAgent: input.userAgent,
        expiresAt: input.expiresAt,
      })
      .returning();
    if (!row) throw new Error("Failed to create user session");
    return row;
  }

  async findValidSessionByTokenHash(
    tokenHash: string,
    now: Date
  ): Promise<{ session: UserSessionRecord; user: UserRecord } | null> {
    const db = this.getDatabase();
    const rows = await db
      .select({
        session: userSessions,
        user: users,
      })
      .from(userSessions)
      .innerJoin(users, eq(userSessions.userId, users.id))
      .where(
        and(
          eq(userSessions.tokenHash, tokenHash),
          isNull(userSessions.revokedAt),
          gt(userSessions.expiresAt, now),
          eq(users.isActive, true)
        )
      )
      .limit(1);

    return rows[0] ?? null;
  }

  async revokeSessionByTokenHash(tokenHash: string, now: Date): Promise<void> {
    const db = this.getDatabase();
    await db
      .update(userSessions)
      .set({ revokedAt: now })
      .where(
        and(
          eq(userSessions.tokenHash, tokenHash),
          isNull(userSessions.revokedAt)
        )
      );
  }

  async getUserData(userId: string): Promise<UserDataSyncPayload> {
    const db = this.getDatabase();
    const [profileRow] = await db
      .select()
      .from(userProfiles)
      .where(eq(userProfiles.userId, userId))
      .limit(1);

    const savedRows = await db
      .select()
      .from(savedSchemes)
      .where(eq(savedSchemes.userId, userId))
      .orderBy(desc(savedSchemes.createdAt));

    const recentRows = await db
      .select()
      .from(recentlyViewedSchemes)
      .where(eq(recentlyViewedSchemes.userId, userId))
      .orderBy(desc(recentlyViewedSchemes.viewedAt))
      .limit(20);

    const historyRows = await db
      .select()
      .from(eligibilityHistory)
      .where(eq(eligibilityHistory.userId, userId))
      .orderBy(desc(eligibilityHistory.createdAt))
      .limit(25);

    const appRows = await db
      .select()
      .from(trackedApplications)
      .where(eq(trackedApplications.userId, userId))
      .orderBy(desc(trackedApplications.createdAt));

    const remRows = await db
      .select()
      .from(userReminders)
      .where(eq(userReminders.userId, userId))
      .orderBy(desc(userReminders.createdAt));

    const locale = (
      profileRow?.locale === "hi" || profileRow?.locale === "mr"
        ? profileRow.locale
        : "en"
    ) as LocaleCode;

    return {
      locale,
      outdoorMode: profileRow?.outdoorMode ?? false,
      selectedStateCode: profileRow?.selectedStateCode ?? "MH",
      wizardProfile: profileRow?.wizardProfile ?? { activities: [] },
      savedSchemeIds: savedRows.map((r) => r.schemeId),
      documentStatuses: profileRow?.documentStatuses ?? {},
      applications: appRows.map((a) => ({
        id: a.id,
        schemeId: a.schemeId,
        schemeSlug: a.schemeSlug,
        schemeName: a.schemeName,
        stage: a.stage as TrackedApplication["stage"],
        referenceNo: a.referenceNo ?? undefined,
        appliedOn: a.appliedOn ?? undefined,
        nextAction: a.nextAction,
        notes: a.notes ?? undefined,
        rejectionReason: a.rejectionReason ?? undefined,
        proofAttachmentName: a.proofAttachmentName ?? undefined,
        events: a.events,
        updatedAt: a.updatedAt,
      })),
      reminders: remRows.map((r) => ({
        id: r.id,
        title: r.title,
        schemeId: r.schemeId ?? undefined,
        schemeName: r.schemeName ?? undefined,
        dueDate: r.dueDate,
        type: r.type as FarmerReminder["type"],
        channel: r.channel as FarmerReminder["channel"],
        completed: r.completed,
      })),
      eligibilityHistory: historyRows.map((h) => ({
        id: h.id,
        profileSnapshot: h.profileSnapshot,
        rulesetVersion: h.rulesetVersion,
        summaryCounts: h.summaryCounts,
        matchedSchemeSlugs: h.matchedSchemeSlugs,
        createdAt: h.createdAt.toISOString(),
      })),
      recentlyViewed: recentRows.map((r) => ({
        schemeId: r.schemeId,
        schemeSlug: r.schemeSlug,
        schemeName: r.schemeName,
        viewedAt: r.viewedAt.toISOString(),
      })),
      notificationPrefs: profileRow?.notificationPrefs ?? DEFAULT_NOTIFICATION_PREFS,
      consents: profileRow?.consents ?? DEFAULT_CONSENTS,
    };
  }

  async saveUserPreferences(
    userId: string,
    patch: Partial<{
      locale: LocaleCode;
      outdoorMode: boolean;
      selectedStateCode: string;
      wizardProfile: FarmerWizardProfile;
      documentStatuses: Record<string, Record<string, DocumentCheckStatus>>;
      notificationPrefs: NotificationPrefsRecord;
      consents: UserConsentsRecord;
    }>,
    now: Date
  ): Promise<UserProfileDataRecord> {
    const db = this.getDatabase();
    const [existing] = await db
      .select()
      .from(userProfiles)
      .where(eq(userProfiles.userId, userId))
      .limit(1);

    const merged = {
      locale: patch.locale ?? (existing?.locale as LocaleCode | undefined) ?? "en",
      outdoorMode: patch.outdoorMode ?? existing?.outdoorMode ?? false,
      selectedStateCode:
        patch.selectedStateCode ?? existing?.selectedStateCode ?? "MH",
      wizardProfile: patch.wizardProfile ?? existing?.wizardProfile ?? { activities: [] },
      documentStatuses: patch.documentStatuses ?? existing?.documentStatuses ?? {},
      notificationPrefs:
        patch.notificationPrefs ??
        existing?.notificationPrefs ??
        DEFAULT_NOTIFICATION_PREFS,
      consents: patch.consents ?? existing?.consents ?? DEFAULT_CONSENTS,
      updatedAt: now,
    };

    if (existing) {
      await db
        .update(userProfiles)
        .set(merged)
        .where(eq(userProfiles.userId, userId));
    } else {
      await db.insert(userProfiles).values({
        userId,
        ...merged,
      });
    }

    return {
      userId,
      ...merged,
    };
  }

  async toggleSavedScheme(
    userId: string,
    schemeId: string,
    schemeSlug?: string
  ): Promise<{ saved: boolean; savedSchemeIds: string[] }> {
    const db = this.getDatabase();
    const [existing] = await db
      .select()
      .from(savedSchemes)
      .where(
        and(
          eq(savedSchemes.userId, userId),
          eq(savedSchemes.schemeId, schemeId)
        )
      )
      .limit(1);

    let saved = false;
    if (existing) {
      await db.delete(savedSchemes).where(eq(savedSchemes.id, existing.id));
      saved = false;
    } else {
      await db.insert(savedSchemes).values({
        userId,
        schemeId,
        schemeSlug: schemeSlug ?? null,
      });
      saved = true;
    }

    const rows = await db
      .select({ schemeId: savedSchemes.schemeId })
      .from(savedSchemes)
      .where(eq(savedSchemes.userId, userId))
      .orderBy(desc(savedSchemes.createdAt));

    return {
      saved,
      savedSchemeIds: rows.map((r) => r.schemeId),
    };
  }

  async recordRecentlyViewed(
    userId: string,
    entry: {
      schemeId: string;
      schemeSlug: string;
      schemeName: LocalizedString;
    },
    now: Date
  ): Promise<RecentlyViewedSchemeEntry[]> {
    const db = this.getDatabase();
    await db
      .insert(recentlyViewedSchemes)
      .values({
        userId,
        schemeId: entry.schemeId,
        schemeSlug: entry.schemeSlug,
        schemeName: entry.schemeName,
        viewedAt: now,
      })
      .onConflictDoUpdate({
        target: [recentlyViewedSchemes.userId, recentlyViewedSchemes.schemeId],
        set: {
          schemeSlug: entry.schemeSlug,
          schemeName: entry.schemeName,
          viewedAt: now,
        },
      });

    const rows = await db
      .select()
      .from(recentlyViewedSchemes)
      .where(eq(recentlyViewedSchemes.userId, userId))
      .orderBy(desc(recentlyViewedSchemes.viewedAt))
      .limit(20);

    return rows.map((r) => ({
      schemeId: r.schemeId,
      schemeSlug: r.schemeSlug,
      schemeName: r.schemeName,
      viewedAt: r.viewedAt.toISOString(),
    }));
  }

  async addEligibilityHistory(
    userId: string,
    entry: {
      profileSnapshot: FarmerWizardProfile;
      rulesetVersion: string;
      summaryCounts: Record<string, number>;
      matchedSchemeSlugs: string[];
    },
    now: Date
  ): Promise<EligibilityHistoryEntry> {
    const db = this.getDatabase();
    const [row] = await db
      .insert(eligibilityHistory)
      .values({
        userId,
        profileSnapshot: entry.profileSnapshot,
        rulesetVersion: entry.rulesetVersion,
        summaryCounts: entry.summaryCounts,
        matchedSchemeSlugs: entry.matchedSchemeSlugs,
        createdAt: now,
      })
      .returning();

    if (!row) throw new Error("Failed to save eligibility history");
    return {
      id: row.id,
      profileSnapshot: row.profileSnapshot,
      rulesetVersion: row.rulesetVersion,
      summaryCounts: row.summaryCounts,
      matchedSchemeSlugs: row.matchedSchemeSlugs,
      createdAt: row.createdAt.toISOString(),
    };
  }

  async upsertTrackedApplication(
    userId: string,
    app: TrackedApplication
  ): Promise<TrackedApplication> {
    const db = this.getDatabase();
    const [existing] = await db
      .select({ id: trackedApplications.id, userId: trackedApplications.userId })
      .from(trackedApplications)
      .where(eq(trackedApplications.id, app.id))
      .limit(1);

    if (existing) {
      if (existing.userId !== userId) {
        throw new Error("FORBIDDEN_APPLICATION_ACCESS");
      }
      await db
        .update(trackedApplications)
        .set({
          stage: app.stage,
          referenceNo: app.referenceNo ?? null,
          appliedOn: app.appliedOn ?? null,
          nextAction: app.nextAction,
          notes: app.notes ?? null,
          rejectionReason: app.rejectionReason ?? null,
          proofAttachmentName: app.proofAttachmentName ?? null,
          events: app.events,
          updatedAt: app.updatedAt,
        })
        .where(
          and(
            eq(trackedApplications.id, app.id),
            eq(trackedApplications.userId, userId)
          )
        );
    } else {
      await db.insert(trackedApplications).values({
        id: app.id,
        userId,
        schemeId: app.schemeId,
        schemeSlug: app.schemeSlug,
        schemeName: app.schemeName,
        stage: app.stage,
        referenceNo: app.referenceNo ?? null,
        appliedOn: app.appliedOn ?? null,
        nextAction: app.nextAction,
        notes: app.notes ?? null,
        rejectionReason: app.rejectionReason ?? null,
        proofAttachmentName: app.proofAttachmentName ?? null,
        events: app.events,
        updatedAt: app.updatedAt,
      });
    }

    return app;
  }

  async getTrackedApplicationById(
    userId: string,
    appId: string
  ): Promise<TrackedApplication | null> {
    const db = this.getDatabase();
    const [row] = await db
      .select()
      .from(trackedApplications)
      .where(
        and(
          eq(trackedApplications.id, appId),
          eq(trackedApplications.userId, userId)
        )
      )
      .limit(1);
    if (!row) return null;
    return {
      id: row.id,
      schemeId: row.schemeId,
      schemeSlug: row.schemeSlug,
      schemeName: row.schemeName,
      stage: row.stage as TrackedApplication["stage"],
      referenceNo: row.referenceNo ?? undefined,
      appliedOn: row.appliedOn ?? undefined,
      nextAction: row.nextAction,
      notes: row.notes ?? undefined,
      rejectionReason: row.rejectionReason ?? undefined,
      proofAttachmentName: row.proofAttachmentName ?? undefined,
      events: row.events,
      updatedAt: row.updatedAt,
    };
  }

  async upsertReminder(
    userId: string,
    rem: FarmerReminder
  ): Promise<FarmerReminder> {
    const db = this.getDatabase();
    const [existing] = await db
      .select({ id: userReminders.id, userId: userReminders.userId })
      .from(userReminders)
      .where(eq(userReminders.id, rem.id))
      .limit(1);

    if (existing) {
      if (existing.userId !== userId) {
        throw new Error("FORBIDDEN_REMINDER_ACCESS");
      }
      await db
        .update(userReminders)
        .set({
          title: rem.title,
          dueDate: rem.dueDate,
          type: rem.type,
          channel: rem.channel,
          completed: rem.completed,
        })
        .where(
          and(eq(userReminders.id, rem.id), eq(userReminders.userId, userId))
        );
      return rem;
    }

    await db.insert(userReminders).values({
      id: rem.id,
      userId,
      title: rem.title,
      schemeId: rem.schemeId ?? null,
      schemeName: rem.schemeName ?? null,
      dueDate: rem.dueDate,
      type: rem.type,
      channel: rem.channel,
      completed: rem.completed,
    });
    return rem;
  }

  async toggleReminderCompleted(
    userId: string,
    reminderId: string
  ): Promise<FarmerReminder | null> {
    const db = this.getDatabase();
    const [existing] = await db
      .select()
      .from(userReminders)
      .where(
        and(
          eq(userReminders.id, reminderId),
          eq(userReminders.userId, userId)
        )
      )
      .limit(1);
    if (!existing) return null;
    const [updated] = await db
      .update(userReminders)
      .set({ completed: !existing.completed })
      .where(
        and(
          eq(userReminders.id, reminderId),
          eq(userReminders.userId, userId)
        )
      )
      .returning();
    if (!updated) return null;
    return {
      id: updated.id,
      title: updated.title,
      schemeId: updated.schemeId ?? undefined,
      schemeName: updated.schemeName ?? undefined,
      dueDate: updated.dueDate,
      type: updated.type as FarmerReminder["type"],
      channel: updated.channel as FarmerReminder["channel"],
      completed: updated.completed,
    };
  }

  async deleteReminder(userId: string, reminderId: string): Promise<boolean> {
    const db = this.getDatabase();
    const deleted = await db
      .delete(userReminders)
      .where(
        and(
          eq(userReminders.id, reminderId),
          eq(userReminders.userId, userId)
        )
      )
      .returning({ id: userReminders.id });
    return deleted.length > 0;
  }

  async deleteUserAccount(userId: string): Promise<void> {
    const db = this.getDatabase();
    await db.delete(users).where(eq(users.id, userId));
  }
}

export const drizzleAuthRepository = new DrizzleAuthRepository();
