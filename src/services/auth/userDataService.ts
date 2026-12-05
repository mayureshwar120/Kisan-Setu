import crypto from "node:crypto";
import { ApiHttpError } from "@/lib/api/http";
import type {
  ApplicationStage,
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
import { drizzleAuthRepository, type AuthRepository } from "./authRepository";

export interface UserDataServiceDeps {
  repo?: AuthRepository;
  now?: () => Date;
}

export async function getAuthenticatedUserData(
  userId: string,
  deps: UserDataServiceDeps = {}
): Promise<UserDataSyncPayload> {
  const repo = deps.repo ?? drizzleAuthRepository;
  return repo.getUserData(userId);
}

export async function toggleSavedSchemeForUser(
  userId: string,
  input: { schemeId: string; schemeSlug?: string },
  deps: UserDataServiceDeps = {}
): Promise<{ saved: boolean; savedSchemeIds: string[] }> {
  const repo = deps.repo ?? drizzleAuthRepository;
  return repo.toggleSavedScheme(userId, input.schemeId, input.schemeSlug);
}

export async function recordRecentlyViewedForUser(
  userId: string,
  input: {
    schemeId: string;
    schemeSlug: string;
    schemeName: LocalizedString;
  },
  deps: UserDataServiceDeps = {}
): Promise<RecentlyViewedSchemeEntry[]> {
  const repo = deps.repo ?? drizzleAuthRepository;
  const now = (deps.now ?? (() => new Date()))();
  return repo.recordRecentlyViewed(userId, input, now);
}

export async function recordEligibilityHistoryForUser(
  userId: string,
  input: {
    profileSnapshot: FarmerWizardProfile;
    rulesetVersion: string;
    summaryCounts: Record<string, number>;
    matchedSchemeSlugs: string[];
  },
  deps: UserDataServiceDeps = {}
): Promise<EligibilityHistoryEntry> {
  const repo = deps.repo ?? drizzleAuthRepository;
  const now = (deps.now ?? (() => new Date()))();
  return repo.addEligibilityHistory(userId, input, now);
}

export async function updatePreferencesForUser(
  userId: string,
  patch: Partial<{
    locale: LocaleCode;
    outdoorMode: boolean;
    selectedStateCode: string;
    wizardProfile: FarmerWizardProfile;
    documentStatuses: Record<string, Record<string, DocumentCheckStatus>>;
    notificationPrefs: UserDataSyncPayload["notificationPrefs"];
    consents: UserDataSyncPayload["consents"];
  }>,
  deps: UserDataServiceDeps = {}
) {
  const repo = deps.repo ?? drizzleAuthRepository;
  const now = (deps.now ?? (() => new Date()))();
  return repo.saveUserPreferences(userId, patch, now);
}

export async function createTrackedApplicationForUser(
  userId: string,
  input: {
    schemeId: string;
    schemeSlug: string;
    schemeName: LocalizedString;
    stage: ApplicationStage;
    referenceNo?: string;
    appliedOn?: string;
    nextAction: string;
    notes?: string;
    proofAttachmentName?: string;
  },
  deps: UserDataServiceDeps = {}
): Promise<TrackedApplication> {
  const repo = deps.repo ?? drizzleAuthRepository;
  const now = (deps.now ?? (() => new Date()))();
  const today = now.toISOString().slice(0, 10);
  const id = `app-${crypto.randomUUID()}`;

  const app: TrackedApplication = {
    id,
    schemeId: input.schemeId,
    schemeSlug: input.schemeSlug,
    schemeName: input.schemeName,
    stage: input.stage,
    referenceNo: input.referenceNo,
    appliedOn: input.appliedOn,
    nextAction: input.nextAction,
    notes: input.notes,
    proofAttachmentName: input.proofAttachmentName,
    updatedAt: today,
    events: [
      {
        id: `ev-${crypto.randomUUID()}`,
        toStage: input.stage,
        note:
          input.notes ||
          `Application logged at stage ${input.stage} (Self-reported).`,
        createdAt: today,
      },
    ],
  };

  return repo.upsertTrackedApplication(userId, app);
}

export async function updateTrackedApplicationForUser(
  userId: string,
  appId: string,
  input: {
    stage: ApplicationStage;
    note: string;
    referenceNo?: string;
    rejectionReason?: string;
    proofAttachmentName?: string;
  },
  deps: UserDataServiceDeps = {}
): Promise<TrackedApplication> {
  const repo = deps.repo ?? drizzleAuthRepository;
  const now = (deps.now ?? (() => new Date()))();
  const today = now.toISOString().slice(0, 10);

  const existing = await repo.getTrackedApplicationById(userId, appId);
  if (!existing) {
    throw new ApiHttpError(
      404,
      "APPLICATION_NOT_FOUND",
      "Tracked application not found for your account."
    );
  }

  const updated: TrackedApplication = {
    ...existing,
    stage: input.stage,
    referenceNo: input.referenceNo ?? existing.referenceNo,
    rejectionReason: input.rejectionReason ?? existing.rejectionReason,
    proofAttachmentName:
      input.proofAttachmentName ?? existing.proofAttachmentName,
    notes: input.note || existing.notes,
    updatedAt: today,
    events: [
      ...existing.events,
      {
        id: `ev-${crypto.randomUUID()}`,
        fromStage: existing.stage,
        toStage: input.stage,
        note: input.note || `Updated status to ${input.stage}`,
        createdAt: today,
      },
    ],
  };

  return repo.upsertTrackedApplication(userId, updated);
}

export async function createReminderForUser(
  userId: string,
  input: Omit<FarmerReminder, "id">,
  deps: UserDataServiceDeps = {}
): Promise<FarmerReminder> {
  const repo = deps.repo ?? drizzleAuthRepository;
  const rem: FarmerReminder = {
    ...input,
    id: `rem-${crypto.randomUUID()}`,
  };
  return repo.upsertReminder(userId, rem);
}

export async function toggleReminderForUser(
  userId: string,
  reminderId: string,
  deps: UserDataServiceDeps = {}
): Promise<FarmerReminder> {
  const repo = deps.repo ?? drizzleAuthRepository;
  const updated = await repo.toggleReminderCompleted(userId, reminderId);
  if (!updated) {
    throw new ApiHttpError(
      404,
      "REMINDER_NOT_FOUND",
      "Reminder not found for your account."
    );
  }
  return updated;
}

export async function deleteReminderForUser(
  userId: string,
  reminderId: string,
  deps: UserDataServiceDeps = {}
): Promise<void> {
  const repo = deps.repo ?? drizzleAuthRepository;
  const deleted = await repo.deleteReminder(userId, reminderId);
  if (!deleted) {
    throw new ApiHttpError(
      404,
      "REMINDER_NOT_FOUND",
      "Reminder not found for your account."
    );
  }
}

export async function deleteUserAccountAndData(
  userId: string,
  deps: UserDataServiceDeps = {}
): Promise<void> {
  const repo = deps.repo ?? drizzleAuthRepository;
  await repo.deleteUserAccount(userId);
}
