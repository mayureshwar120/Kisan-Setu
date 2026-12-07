import crypto from "node:crypto";
import type {
  AdminRecoveryCodeRecord,
  AdminTotpCredentialRecord,
  AuthIdentityRecord,
  AuthRepository,
  OtpChallengeRecord,
  UserProfileDataRecord,
  UserRecord,
  UserSessionRecord,
} from "@/services/auth/authRepository";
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
import type {
  NotificationPrefsRecord,
  UserConsentsRecord,
} from "@/db/schema";

export class InMemoryAuthRepository implements AuthRepository {
  users = new Map<string, UserRecord>();
  identities: AuthIdentityRecord[] = [];
  challenges: OtpChallengeRecord[] = [];
  rateLimits = new Map<string, { windowStart: Date; count: number }>();
  sessions = new Map<string, UserSessionRecord>();
  adminTotpCredentials = new Map<string, AdminTotpCredentialRecord>();
  adminRecoveryCodes: AdminRecoveryCodeRecord[] = [];
  adminAuthEvents: {
    id: string;
    userId: string | null;
    email: string | null;
    eventType: string;
    ipAddress: string | null;
    userAgent: string | null;
    summary: string | null;
    createdAt: Date;
  }[] = [];

  profiles = new Map<string, UserProfileDataRecord>();
  savedSchemes = new Map<string, Set<string>>();
  recentlyViewed = new Map<string, RecentlyViewedSchemeEntry[]>();
  eligibilityHistory = new Map<string, EligibilityHistoryEntry[]>();
  applications = new Map<string, TrackedApplication & { userId: string }>();
  reminders = new Map<string, FarmerReminder & { userId: string }>();

  async consumeRateLimit(
    bucketKey: string,
    limit: number,
    windowMs: number,
    now: Date
  ): Promise<{ allowed: boolean; remaining: number; retryAfterSeconds: number }> {
    const existing = this.rateLimits.get(bucketKey);
    if (!existing || now.getTime() - existing.windowStart.getTime() >= windowMs) {
      this.rateLimits.set(bucketKey, { windowStart: now, count: 1 });
      return {
        allowed: true,
        remaining: Math.max(0, limit - 1),
        retryAfterSeconds: 0,
      };
    }

    if (existing.count >= limit) {
      const retryAfterMs = Math.max(
        1000,
        existing.windowStart.getTime() + windowMs - now.getTime()
      );
      return {
        allowed: false,
        remaining: 0,
        retryAfterSeconds: Math.ceil(retryAfterMs / 1000),
      };
    }

    existing.count += 1;
    return {
      allowed: true,
      remaining: Math.max(0, limit - existing.count),
      retryAfterSeconds: 0,
    };
  }

  async getLatestActiveOtpChallenge(params: {
    channel: "EMAIL" | "SMS";
    purpose: "LOGIN" | "LINK_EMAIL" | "LINK_MOBILE";
    target: string;
  }): Promise<OtpChallengeRecord | null> {
    const matches = this.challenges
      .filter(
        (c) =>
          c.channel === params.channel &&
          c.purpose === params.purpose &&
          c.target === params.target &&
          c.consumedAt === null &&
          c.invalidatedAt === null
      )
      .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime());
    return matches[0] ?? null;
  }

  async invalidateActiveOtpChallenges(params: {
    channel: "EMAIL" | "SMS";
    purpose: "LOGIN" | "LINK_EMAIL" | "LINK_MOBILE";
    target: string;
    now: Date;
  }): Promise<void> {
    for (const c of this.challenges) {
      if (
        c.channel === params.channel &&
        c.purpose === params.purpose &&
        c.target === params.target &&
        c.consumedAt === null &&
        c.invalidatedAt === null
      ) {
        c.invalidatedAt = params.now;
      }
    }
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
    const row: OtpChallengeRecord = {
      id: crypto.randomUUID(),
      channel: input.channel,
      purpose: input.purpose,
      target: input.target,
      userId: input.userId,
      codeHash: input.codeHash,
      salt: input.salt,
      attempts: 0,
      maxAttempts: input.maxAttempts,
      requestIp: input.requestIp,
      expiresAt: input.expiresAt,
      consumedAt: null,
      invalidatedAt: null,
      resendAvailableAt: input.resendAvailableAt,
      createdAt: new Date(input.expiresAt.getTime() - 5 * 60 * 1000),
    };
    this.challenges.push(row);
    return row;
  }

  async incrementOtpAttempts(
    challengeId: string,
    now: Date
  ): Promise<OtpChallengeRecord | null> {
    const c = this.challenges.find((x) => x.id === challengeId);
    if (!c) return null;
    c.attempts += 1;
    if (c.attempts >= c.maxAttempts) {
      c.invalidatedAt = now;
    }
    return { ...c };
  }

  async consumeOtpChallenge(challengeId: string, now: Date): Promise<boolean> {
    const c = this.challenges.find((x) => x.id === challengeId);
    if (
      !c ||
      c.consumedAt !== null ||
      c.invalidatedAt !== null ||
      c.expiresAt <= now
    ) {
      return false;
    }
    c.consumedAt = now;
    return true;
  }

  async findUserById(userId: string): Promise<UserRecord | null> {
    return this.users.get(userId) ?? null;
  }

  async findUserByEmail(email: string): Promise<UserRecord | null> {
    for (const u of this.users.values()) {
      if (u.email === email) return u;
    }
    return null;
  }

  async findUserByVerifiedEmail(email: string): Promise<UserRecord | null> {
    for (const u of this.users.values()) {
      if (u.email === email && u.emailVerified) return u;
    }
    return null;
  }

  async findUserByVerifiedPhone(phoneE164: string): Promise<UserRecord | null> {
    for (const u of this.users.values()) {
      if (u.phoneE164 === phoneE164 && u.phoneVerified) return u;
    }
    return null;
  }

  async findIdentity(
    provider: AuthProviderType,
    providerSubject: string
  ): Promise<AuthIdentityRecord | null> {
    return (
      this.identities.find(
        (i) => i.provider === provider && i.providerSubject === providerSubject
      ) ?? null
    );
  }

  async listIdentitiesForUser(userId: string): Promise<AuthIdentityRecord[]> {
    return this.identities.filter((i) => i.userId === userId);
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
    const user: UserRecord = {
      id: crypto.randomUUID(),
      displayName: input.displayName ?? null,
      email: input.email ?? null,
      emailVerified: input.emailVerified ?? false,
      emailVerifiedAt: input.emailVerified ? input.now : null,
      phoneE164: input.phoneE164 ?? null,
      phoneVerified: input.phoneVerified ?? false,
      phoneVerifiedAt: input.phoneVerified ? input.now : null,
      avatarUrl: input.avatarUrl ?? null,
      role: "FARMER",
      isActive: true,
      lastLoginAt: input.now,
      createdAt: input.now,
      updatedAt: input.now,
    };
    this.users.set(user.id, user);
    return user;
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
    const existing = this.users.get(userId);
    if (!existing) throw new Error("User not found");
    const updated: UserRecord = {
      ...existing,
      ...patch,
      updatedAt: now,
    };
    this.users.set(userId, updated);
    return updated;
  }

  async createStaffUser(input: {
    email: string;
    displayName?: string | null;
    role: string;
    now: Date;
  }): Promise<UserRecord> {
    const user: UserRecord = {
      id: crypto.randomUUID(),
      displayName: input.displayName ?? null,
      email: input.email,
      emailVerified: true,
      emailVerifiedAt: input.now,
      phoneE164: null,
      phoneVerified: false,
      phoneVerifiedAt: null,
      avatarUrl: null,
      role: input.role,
      isActive: true,
      lastLoginAt: null,
      createdAt: input.now,
      updatedAt: input.now,
    };
    this.users.set(user.id, user);
    return user;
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
    const existing = this.users.get(userId);
    if (!existing) throw new Error("Staff user not found");
    const updated: UserRecord = {
      ...existing,
      ...patch,
      updatedAt: now,
    };
    this.users.set(userId, updated);
    return updated;
  }

  async getAdminTotpCredential(
    userId: string
  ): Promise<AdminTotpCredentialRecord | null> {
    const cred = this.adminTotpCredentials.get(userId);
    return cred ? { ...cred } : null;
  }

  async upsertPendingAdminTotpCredential(input: {
    userId: string;
    encryptedSecret: string;
    enrolledBy: string | null;
    now: Date;
  }): Promise<AdminTotpCredentialRecord> {
    const cred: AdminTotpCredentialRecord = {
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
    };
    this.adminTotpCredentials.set(input.userId, cred);
    return { ...cred };
  }

  async confirmAdminTotpEnrollment(input: {
    userId: string;
    matchedStep: number;
    now: Date;
  }): Promise<boolean> {
    const cred = this.adminTotpCredentials.get(input.userId);
    if (!cred || cred.totpEnabled) return false;
    cred.totpEnabled = true;
    cred.confirmedAt = input.now;
    cred.lastUsedStep = input.matchedStep;
    cred.failedAttempts = 0;
    cred.lockedUntil = null;
    cred.lastUsedAt = input.now;
    cred.updatedAt = input.now;
    return true;
  }

  async consumeAdminTotpStep(input: {
    userId: string;
    matchedStep: number;
    now: Date;
  }): Promise<boolean> {
    const cred = this.adminTotpCredentials.get(input.userId);
    if (!cred || !cred.totpEnabled) return false;
    if (cred.lastUsedStep !== null && cred.lastUsedStep >= input.matchedStep) {
      return false;
    }
    cred.lastUsedStep = input.matchedStep;
    cred.lastUsedAt = input.now;
    cred.failedAttempts = 0;
    cred.lockedUntil = null;
    cred.updatedAt = input.now;
    return true;
  }

  async recordAdminTotpFailure(input: {
    userId: string;
    now: Date;
    maxFailures: number;
    lockDurationMs: number;
  }): Promise<{ failedAttempts: number; lockedUntil: Date | null }> {
    const cred = this.adminTotpCredentials.get(input.userId);
    if (!cred) return { failedAttempts: 0, lockedUntil: null };
    const nextFailed =
      cred.lockedUntil && cred.lockedUntil <= input.now
        ? 1
        : cred.failedAttempts + 1;
    const lockedUntil =
      nextFailed >= input.maxFailures
        ? new Date(input.now.getTime() + input.lockDurationMs)
        : null;
    cred.failedAttempts = nextFailed;
    cred.lockedUntil = lockedUntil;
    cred.updatedAt = input.now;
    return { failedAttempts: nextFailed, lockedUntil };
  }

  async resetAdminTotpFailures(userId: string, now: Date): Promise<void> {
    const cred = this.adminTotpCredentials.get(userId);
    if (!cred) return;
    cred.failedAttempts = 0;
    cred.lockedUntil = null;
    cred.lastUsedAt = now;
    cred.updatedAt = now;
  }

  async replaceAdminRecoveryCodes(
    userId: string,
    codes: { codeHash: string; salt: string }[],
    now: Date
  ): Promise<void> {
    this.adminRecoveryCodes = this.adminRecoveryCodes.filter(
      (c) => c.userId !== userId
    );
    for (const c of codes) {
      this.adminRecoveryCodes.push({
        id: crypto.randomUUID(),
        userId,
        codeHash: c.codeHash,
        salt: c.salt,
        usedAt: null,
        createdAt: now,
      });
    }
  }

  async listUnusedAdminRecoveryCodes(
    userId: string
  ): Promise<AdminRecoveryCodeRecord[]> {
    return this.adminRecoveryCodes
      .filter((c) => c.userId === userId && c.usedAt === null)
      .map((c) => ({ ...c }));
  }

  async consumeAdminRecoveryCode(codeId: string, now: Date): Promise<boolean> {
    const found = this.adminRecoveryCodes.find(
      (c) => c.id === codeId && c.usedAt === null
    );
    if (!found) return false;
    found.usedAt = now;
    return true;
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
    this.adminAuthEvents.push({
      id: crypto.randomUUID(),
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
    const existing = this.identities.find(
      (i) => i.userId === input.userId && i.provider === input.provider
    );
    if (existing) {
      existing.providerSubject = input.providerSubject;
      existing.verifiedEmail = input.verifiedEmail ?? existing.verifiedEmail;
      existing.verifiedPhoneE164 =
        input.verifiedPhoneE164 ?? existing.verifiedPhoneE164;
      existing.emailVerified = input.emailVerified ?? existing.emailVerified;
      existing.phoneVerified = input.phoneVerified ?? existing.phoneVerified;
      existing.metadata = input.metadata ?? existing.metadata;
      existing.lastUsedAt = input.now;
      return existing;
    }

    const created: AuthIdentityRecord = {
      id: crypto.randomUUID(),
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
    };
    this.identities.push(created);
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
    const now = new Date();
    const row: UserSessionRecord = {
      id: crypto.randomUUID(),
      userId: input.userId,
      tokenHash: input.tokenHash,
      authMethod: input.authMethod,
      ipAddress: input.ipAddress,
      userAgent: input.userAgent,
      expiresAt: input.expiresAt,
      revokedAt: null,
      lastSeenAt: now,
      createdAt: now,
    };
    this.sessions.set(input.tokenHash, row);
    return row;
  }

  async findValidSessionByTokenHash(
    tokenHash: string,
    now: Date
  ): Promise<{ session: UserSessionRecord; user: UserRecord } | null> {
    const session = this.sessions.get(tokenHash);
    if (!session || session.revokedAt !== null || session.expiresAt <= now) {
      return null;
    }
    const user = this.users.get(session.userId);
    if (!user || !user.isActive) return null;
    return { session, user };
  }

  async revokeSessionByTokenHash(tokenHash: string, now: Date): Promise<void> {
    const session = this.sessions.get(tokenHash);
    if (session && !session.revokedAt) {
      session.revokedAt = now;
    }
  }

  async getUserData(userId: string): Promise<UserDataSyncPayload> {
    const prof = this.profiles.get(userId);
    const saved = Array.from(this.savedSchemes.get(userId) ?? []);
    const recent = this.recentlyViewed.get(userId) ?? [];
    const history = this.eligibilityHistory.get(userId) ?? [];
    const apps = Array.from(this.applications.values())
      .filter((a) => a.userId === userId)
      .map(({ userId: _u, ...rest }) => rest);
    const rems = Array.from(this.reminders.values())
      .filter((r) => r.userId === userId)
      .map(({ userId: _u, ...rest }) => rest);

    return {
      locale: prof?.locale ?? "en",
      outdoorMode: prof?.outdoorMode ?? false,
      selectedStateCode: prof?.selectedStateCode ?? "MH",
      wizardProfile: prof?.wizardProfile ?? { activities: [] },
      savedSchemeIds: saved,
      documentStatuses: prof?.documentStatuses ?? {},
      applications: apps,
      reminders: rems,
      eligibilityHistory: history,
      recentlyViewed: recent,
      notificationPrefs: prof?.notificationPrefs ?? {
        inApp: true,
        sms: false,
        quietHours: true,
        frequency: "IMMEDIATE",
      },
      consents: prof?.consents ?? {
        eligibilityStorage: true,
        reminderAlerts: true,
        partnerCallback: false,
      },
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
    const existing = this.profiles.get(userId);
    const merged: UserProfileDataRecord = {
      userId,
      locale: patch.locale ?? existing?.locale ?? "en",
      outdoorMode: patch.outdoorMode ?? existing?.outdoorMode ?? false,
      selectedStateCode:
        patch.selectedStateCode ?? existing?.selectedStateCode ?? "MH",
      wizardProfile: patch.wizardProfile ?? existing?.wizardProfile ?? { activities: [] },
      documentStatuses: patch.documentStatuses ?? existing?.documentStatuses ?? {},
      notificationPrefs: patch.notificationPrefs ??
        existing?.notificationPrefs ?? {
          inApp: true,
          sms: false,
          quietHours: true,
          frequency: "IMMEDIATE",
        },
      consents: patch.consents ??
        existing?.consents ?? {
          eligibilityStorage: true,
          reminderAlerts: true,
          partnerCallback: false,
        },
      updatedAt: now,
    };
    this.profiles.set(userId, merged);
    return merged;
  }

  async toggleSavedScheme(
    userId: string,
    schemeId: string
  ): Promise<{ saved: boolean; savedSchemeIds: string[] }> {
    const set = this.savedSchemes.get(userId) ?? new Set<string>();
    let saved = false;
    if (set.has(schemeId)) {
      set.delete(schemeId);
      saved = false;
    } else {
      set.add(schemeId);
      saved = true;
    }
    this.savedSchemes.set(userId, set);
    return { saved, savedSchemeIds: Array.from(set) };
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
    const list = (this.recentlyViewed.get(userId) ?? []).filter(
      (i) => i.schemeId !== entry.schemeId
    );
    const next: RecentlyViewedSchemeEntry[] = [
      {
        schemeId: entry.schemeId,
        schemeSlug: entry.schemeSlug,
        schemeName: entry.schemeName,
        viewedAt: now.toISOString(),
      },
      ...list,
    ].slice(0, 20);
    this.recentlyViewed.set(userId, next);
    return next;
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
    const item: EligibilityHistoryEntry = {
      id: crypto.randomUUID(),
      ...entry,
      createdAt: now.toISOString(),
    };
    const list = [item, ...(this.eligibilityHistory.get(userId) ?? [])].slice(
      0,
      25
    );
    this.eligibilityHistory.set(userId, list);
    return item;
  }

  async upsertTrackedApplication(
    userId: string,
    app: TrackedApplication
  ): Promise<TrackedApplication> {
    this.applications.set(app.id, { ...app, userId });
    return app;
  }

  async getTrackedApplicationById(
    userId: string,
    appId: string
  ): Promise<TrackedApplication | null> {
    const found = this.applications.get(appId);
    if (!found || found.userId !== userId) return null;
    const { userId: _u, ...rest } = found;
    return rest;
  }

  async upsertReminder(
    userId: string,
    rem: FarmerReminder
  ): Promise<FarmerReminder> {
    const existing = this.reminders.get(rem.id);
    if (existing && existing.userId !== userId) {
      throw new Error("FORBIDDEN_REMINDER_ACCESS");
    }
    this.reminders.set(rem.id, { ...rem, userId });
    return rem;
  }

  async toggleReminderCompleted(
    userId: string,
    reminderId: string
  ): Promise<FarmerReminder | null> {
    const found = this.reminders.get(reminderId);
    if (!found || found.userId !== userId) return null;
    found.completed = !found.completed;
    const { userId: _u, ...rest } = found;
    return rest;
  }

  async deleteReminder(userId: string, reminderId: string): Promise<boolean> {
    const found = this.reminders.get(reminderId);
    if (!found || found.userId !== userId) return false;
    return this.reminders.delete(reminderId);
  }

  async deleteUserAccount(userId: string): Promise<void> {
    this.users.delete(userId);
    this.identities = this.identities.filter((i) => i.userId !== userId);
    for (const [hash, sess] of this.sessions.entries()) {
      if (sess.userId === userId) this.sessions.delete(hash);
    }
    this.profiles.delete(userId);
    this.savedSchemes.delete(userId);
    this.recentlyViewed.delete(userId);
    this.eligibilityHistory.delete(userId);
    for (const [id, app] of this.applications.entries()) {
      if (app.userId === userId) this.applications.delete(id);
    }
    for (const [id, rem] of this.reminders.entries()) {
      if (rem.userId === userId) this.reminders.delete(id);
    }
  }
}
