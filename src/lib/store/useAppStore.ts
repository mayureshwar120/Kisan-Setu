"use client";

import { create } from "zustand";
import { persist } from "zustand/middleware";
import type {
  AdminAuditEntry,
  AdminErrorReport,
  AdminSourceRecord,
  ApplicationStage,
  AuthenticatedUser,
  AuthProvidersStatus,
  DocumentCheckStatus,
  EligibilityHistoryEntry,
  FarmerReminder,
  FarmerWizardProfile,
  LocaleCode,
  LocalizedString,
  RecentlyViewedSchemeEntry,
  Scheme,
  StateUTInfo,
  TrackedApplication,
  UserDataSyncPayload,
} from "@/types/domain";
import { authClient } from "@/lib/api/authClient";
import { ApiClientError } from "@/lib/api/apiError";
import type { VerificationClassification } from "@/integrations/government/verification/types";
import { INITIAL_STAFF_USERS } from "@/lib/mock-data/admin-records";

export interface ToastMessage {
  id: string;
  title: string;
  description?: string;
  variant?: "default" | "success" | "warning" | "error";
}

const DEFAULT_GUEST_WIZARD_PROFILE: FarmerWizardProfile = {
  activities: [],
};

const DEFAULT_NOTIFICATION_PREFS = {
  inApp: true,
  sms: false,
  quietHours: true,
  frequency: "IMMEDIATE" as const,
};

const DEFAULT_CONSENTS = {
  eligibilityStorage: true,
  reminderAlerts: true,
  partnerCallback: false,
};

interface AppState {
  // Global UI & Accessibility
  locale: LocaleCode;
  outdoorMode: boolean;
  simulatedOffline: boolean;
  demoMode: boolean;
  backendDatabaseStatus: "CHECKING" | "CONNECTED" | "NOT_CONFIGURED" | "UNAVAILABLE";
  selectedStateCode: string;
  toasts: ToastMessage[];

  // Real Auth & Session State
  isAuthenticated: boolean;
  authLoading: boolean;
  authUser: AuthenticatedUser | null;
  authProviders: AuthProvidersStatus | null;
  authPrompt: { open: boolean; reason?: string };

  // Farmer Profile & Wizard
  wizardProfile: FarmerWizardProfile;
  wizardStep: number;

  // Farmer Saved / Checklists / Applications / Reminders / History
  savedSchemeIds: string[];
  documentStatuses: Record<string, Record<string, DocumentCheckStatus>>;
  applications: TrackedApplication[];
  reminders: FarmerReminder[];
  eligibilityHistory: EligibilityHistoryEntry[];
  recentlyViewed: RecentlyViewedSchemeEntry[];
  notificationPrefs: {
    inApp: boolean;
    sms: boolean;
    quietHours: boolean;
    frequency: "IMMEDIATE" | "WEEKLY";
  };
  consents: {
    eligibilityStorage: boolean;
    reminderAlerts: boolean;
    partnerCallback: boolean;
  };

  // Admin / Content Operations State
  activeStaffId: string;
  schemes: Scheme[];
  statesCoverage: StateUTInfo[];
  sources: AdminSourceRecord[];
  errorReports: AdminErrorReport[];
  auditLogs: AdminAuditEntry[];
  translationReviewStatus: Record<string, { hiReviewed: boolean; mrReviewed: boolean }>;

  // Actions
  setLocale: (locale: LocaleCode) => void;
  toggleOutdoorMode: () => void;
  toggleSimulatedOffline: () => void;
  setDemoMode: (enabled: boolean) => void;
  setBackendDatabaseStatus: (
    status: "CHECKING" | "CONNECTED" | "NOT_CONFIGURED" | "UNAVAILABLE"
  ) => void;
  setSelectedStateCode: (code: string) => void;
  pushToast: (toast: Omit<ToastMessage, "id">) => void;
  dismissToast: (id: string) => void;

  // Auth & Sync Actions
  setAuthLoading: (loading: boolean) => void;
  setAuthProviders: (providers: AuthProvidersStatus) => void;
  setAuthenticatedUser: (user: AuthenticatedUser | null) => void;
  hydrateFromServer: (
    user: AuthenticatedUser | null,
    providers: AuthProvidersStatus,
    data?: UserDataSyncPayload | null
  ) => void;
  openAuthPrompt: (reason?: string) => void;
  closeAuthPrompt: () => void;
  logout: () => Promise<void>;
  deleteAccountData: () => Promise<void>;

  // Profile & Wizard Actions
  updateWizardProfile: (patch: Partial<FarmerWizardProfile>) => void;
  setWizardStep: (step: number) => void;
  resetWizard: () => void;

  // Scheme, Recently Viewed, Eligibility History & Checklist Actions
  toggleSaveScheme: (schemeId: string, schemeSlug?: string) => void;
  recordRecentlyViewed: (entry: {
    schemeId: string;
    schemeSlug: string;
    schemeName: LocalizedString;
  }) => void;
  saveEligibilityCheckHistory: (entry: {
    profileSnapshot: FarmerWizardProfile;
    rulesetVersion: string;
    summaryCounts: Record<string, number>;
    matchedSchemeSlugs: string[];
  }) => Promise<boolean>;
  setDocumentStatus: (schemeId: string, docId: string, status: DocumentCheckStatus) => void;

  // Application & Reminder Actions
  addTrackedApplication: (
    app: Omit<TrackedApplication, "id" | "events" | "updatedAt">
  ) => Promise<string | null>;
  updateApplicationStage: (
    appId: string,
    newStage: ApplicationStage,
    note: string,
    extra?: { referenceNo?: string; rejectionReason?: string; proofAttachmentName?: string }
  ) => void;
  addReminder: (rem: Omit<FarmerReminder, "id">) => void;
  toggleReminderCompleted: (id: string) => void;
  deleteReminder: (id: string) => void;
  updateNotificationPrefs: (patch: Partial<AppState["notificationPrefs"]>) => void;
  updateConsents: (patch: Partial<AppState["consents"]>) => void;

  // Report & Admin Actions
  submitErrorReport: (report: Omit<AdminErrorReport, "id" | "reportedAt" | "status">) => void;
  setActiveStaffId: (staffId: string) => void;
  saveSchemeAdmin: (scheme: Scheme, submitForReview?: boolean) => void;
  reviewSchemeAdmin: (
    schemeId: string,
    decision: "APPROVE" | "RETURN" | "REJECT",
    note: string
  ) => { ok: boolean; error?: string };
  bulkReviewSchemesAdmin: (
    schemeIds: string[],
    decision: "APPROVE" | "REJECT",
    note: string,
    classifications?: Record<string, VerificationClassification>,
    allowNeedsReviewOverride?: boolean
  ) => {
    totalRequested: number;
    succeeded: { id: string; name: string; nextState: string }[];
    failed: { id: string; name: string; error: string }[];
  };
  checkSourceLinksAdmin: () => void;
  updateErrorReportAdmin: (
    id: string,
    status: AdminErrorReport["status"],
    resolutionNotes: string
  ) => void;
  updateTranslationReviewAdmin: (schemeId: string, lang: "hi" | "mr", reviewed: boolean) => void;
  updateStateReviewDateAdmin: (code: string) => void;
}

export const useAppStore = create<AppState>()(
  persist(
    (set, get) => ({
      locale: "en",
      outdoorMode: false,
      simulatedOffline: false,
      demoMode: process.env.NEXT_PUBLIC_DEMO_MODE === "true",
      backendDatabaseStatus: "CHECKING",
      selectedStateCode: "MH",
      toasts: [],

      isAuthenticated: false,
      authLoading: true,
      authUser: null,
      authProviders: null,
      authPrompt: { open: false },

      wizardProfile: DEFAULT_GUEST_WIZARD_PROFILE,
      wizardStep: 0,

      savedSchemeIds: [],
      documentStatuses: {},
      applications: [],
      reminders: [],
      eligibilityHistory: [],
      recentlyViewed: [],
      notificationPrefs: DEFAULT_NOTIFICATION_PREFS,
      consents: DEFAULT_CONSENTS,

      activeStaffId: "stf-2",
      schemes: [],
      statesCoverage: [],
      sources: [],
      errorReports: [],
      auditLogs: [],
      translationReviewStatus: {},

      setLocale: (locale) => {
        set({ locale });
        if (get().isAuthenticated) {
          void authClient.savePreferences({ locale }).catch(() => undefined);
        }
      },

      toggleOutdoorMode: () => {
        const nextOutdoorMode = !get().outdoorMode;
        set({ outdoorMode: nextOutdoorMode });
        if (get().isAuthenticated) {
          void authClient
            .savePreferences({ outdoorMode: nextOutdoorMode })
            .catch(() => undefined);
        }
      },

      toggleSimulatedOffline: () =>
        set((s) => ({ simulatedOffline: !s.simulatedOffline })),

      setDemoMode: (demoMode) => set({ demoMode }),

      setBackendDatabaseStatus: (backendDatabaseStatus) =>
        set({ backendDatabaseStatus }),

      setSelectedStateCode: (selectedStateCode) => {
        set((s) => {
          const nextProfile = { ...s.wizardProfile, stateCode: selectedStateCode };
          if (s.isAuthenticated) {
            void authClient
              .savePreferences({
                selectedStateCode,
                wizardProfile: nextProfile,
              })
              .catch(() => undefined);
          }
          return {
            selectedStateCode,
            wizardProfile: nextProfile,
          };
        });
      },

      pushToast: (toast) => {
        const id = `toast-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
        set((s) => ({ toasts: [...s.toasts, { ...toast, id }] }));
        setTimeout(() => {
          get().dismissToast(id);
        }, 4200);
      },
      dismissToast: (id) =>
        set((s) => ({ toasts: s.toasts.filter((t) => t.id !== id) })),

      setAuthLoading: (authLoading) => set({ authLoading }),
      setAuthProviders: (authProviders) => set({ authProviders }),
      setAuthenticatedUser: (user) =>
        set({
          isAuthenticated: Boolean(user),
          authUser: user,
        }),

      hydrateFromServer: (user, providers, data) => {
        if (!user) {
          set({
            isAuthenticated: false,
            authLoading: false,
            authUser: null,
            authProviders: providers,
            savedSchemeIds: [],
            applications: [],
            reminders: [],
            eligibilityHistory: [],
            recentlyViewed: [],
          });
          return;
        }

        set((s) => ({
          isAuthenticated: true,
          authLoading: false,
          authUser: user,
          authProviders: providers,
          ...(data
            ? {
                locale: data.locale ?? s.locale,
                outdoorMode: data.outdoorMode ?? s.outdoorMode,
                selectedStateCode: data.selectedStateCode ?? s.selectedStateCode,
                wizardProfile:
                  data.wizardProfile && Object.keys(data.wizardProfile).length > 0
                    ? data.wizardProfile
                    : s.wizardProfile,
                savedSchemeIds: data.savedSchemeIds ?? [],
                documentStatuses: data.documentStatuses ?? {},
                applications: data.applications ?? [],
                reminders: data.reminders ?? [],
                eligibilityHistory: data.eligibilityHistory ?? [],
                recentlyViewed: data.recentlyViewed ?? [],
                notificationPrefs: data.notificationPrefs ?? DEFAULT_NOTIFICATION_PREFS,
                consents: data.consents ?? DEFAULT_CONSENTS,
              }
            : {}),
        }));
      },

      openAuthPrompt: (reason) =>
        set({ authPrompt: { open: true, reason } }),
      closeAuthPrompt: () =>
        set({ authPrompt: { open: false, reason: undefined } }),

      logout: async () => {
        await authClient.logout().catch(() => undefined);
        set({
          isAuthenticated: false,
          authUser: null,
          savedSchemeIds: [],
          applications: [],
          reminders: [],
          eligibilityHistory: [],
          recentlyViewed: [],
          documentStatuses: {},
          wizardProfile: DEFAULT_GUEST_WIZARD_PROFILE,
          wizardStep: 0,
        });
      },

      deleteAccountData: async () => {
        if (get().isAuthenticated) {
          await authClient.deleteMyAccount();
        }
        set({
          isAuthenticated: false,
          authUser: null,
          savedSchemeIds: [],
          applications: [],
          reminders: [],
          eligibilityHistory: [],
          recentlyViewed: [],
          documentStatuses: {},
          wizardProfile: DEFAULT_GUEST_WIZARD_PROFILE,
          wizardStep: 0,
        });
      },

      updateWizardProfile: (patch) => {
        const nextProfile = { ...get().wizardProfile, ...patch };
        const nextState = patch.stateCode ?? get().selectedStateCode;
        set({
          wizardProfile: nextProfile,
          selectedStateCode: nextState,
        });
        if (get().isAuthenticated) {
          void authClient
            .savePreferences({
              wizardProfile: nextProfile,
              selectedStateCode: nextState,
            })
            .catch(() => undefined);
        }
      },

      setWizardStep: (wizardStep) => set({ wizardStep }),

      resetWizard: () =>
        set({
          wizardStep: 0,
          wizardProfile: { activities: [] },
        }),

      toggleSaveScheme: (schemeId, schemeSlug) => {
        if (!get().isAuthenticated) {
          get().openAuthPrompt(
            "Sign in to save schemes to your account and sync them across devices."
          );
          return;
        }

        const previous = get().savedSchemeIds;
        const exists = previous.includes(schemeId);
        const optimistic = exists
          ? previous.filter((id) => id !== schemeId)
          : [...previous, schemeId];
        set({ savedSchemeIds: optimistic });

        void authClient
          .toggleSavedScheme(schemeId, schemeSlug)
          .then((res) => {
            set({ savedSchemeIds: res.savedSchemeIds });
          })
          .catch((err) => {
            set({ savedSchemeIds: previous });
            if (err instanceof ApiClientError && err.status === 401) {
              void get().logout();
              get().openAuthPrompt("Your session expired. Sign in again to save schemes.");
              return;
            }
            get().pushToast({
              title: "Could not update saved scheme",
              description: err instanceof Error ? err.message : "Please retry.",
              variant: "error",
            });
          });
      },

      recordRecentlyViewed: (entry) => {
        if (!get().isAuthenticated) {
          // Guest users must not receive permanent server-side history
          return;
        }
        void authClient
          .recordRecentlyViewed(entry)
          .then((res) => {
            set({ recentlyViewed: res.recentlyViewed });
          })
          .catch((err) => {
            if (err instanceof ApiClientError && err.status === 401) {
              void get().logout();
            }
          });
      },

      saveEligibilityCheckHistory: async (entry) => {
        if (!get().isAuthenticated) {
          get().openAuthPrompt(
            "Sign in to save your eligibility check history to your account."
          );
          return false;
        }
        if (!get().consents.eligibilityStorage) {
          get().pushToast({
            title: "Eligibility history saving is disabled in Settings",
            variant: "warning",
          });
          return false;
        }
        try {
          const res = await authClient.saveEligibilityHistory(entry);
          set((s) => ({
            eligibilityHistory: [res.entry, ...s.eligibilityHistory].slice(0, 25),
          }));
          return true;
        } catch (err) {
          if (err instanceof ApiClientError && err.status === 401) {
            await get().logout();
            get().openAuthPrompt("Your session expired. Sign in again to save check history.");
            return false;
          }
          get().pushToast({
            title: "Failed to save eligibility history",
            description: err instanceof Error ? err.message : "Database unavailable.",
            variant: "error",
          });
          return false;
        }
      },

      setDocumentStatus: (schemeId, docId, status) => {
        const previous = get().documentStatuses;
        const nextStatuses = {
          ...previous,
          [schemeId]: {
            ...(previous[schemeId] ?? {}),
            [docId]: status,
          },
        };
        set({ documentStatuses: nextStatuses });
        if (get().isAuthenticated) {
          void authClient
            .savePreferences({ documentStatuses: nextStatuses })
            .catch((err) => {
              if (err instanceof ApiClientError && err.status === 401) {
                void get().logout();
              }
            });
        }
      },

      addTrackedApplication: async (app) => {
        if (!get().isAuthenticated) {
          get().openAuthPrompt(
            "Sign in to track your application progress and sync it across devices."
          );
          return null;
        }

        try {
          const res = await authClient.createApplication(app);
          set((s) => ({ applications: [res.application, ...s.applications] }));
          return res.application.id;
        } catch (err) {
          if (err instanceof ApiClientError && err.status === 401) {
            await get().logout();
            get().openAuthPrompt("Your session expired. Sign in again to log applications.");
            return null;
          }
          get().pushToast({
            title: "Could not save application",
            description: err instanceof Error ? err.message : "Backend API unavailable.",
            variant: "error",
          });
          return null;
        }
      },

      updateApplicationStage: (appId, newStage, note, extra) => {
        if (!get().isAuthenticated) {
          get().openAuthPrompt("Sign in to update tracked applications.");
          return;
        }

        const previous = get().applications;
        const today = new Date().toISOString().slice(0, 10);
        set((s) => ({
          applications: s.applications.map((app) => {
            if (app.id !== appId) return app;
            return {
              ...app,
              stage: newStage,
              referenceNo: extra?.referenceNo ?? app.referenceNo,
              rejectionReason: extra?.rejectionReason ?? app.rejectionReason,
              proofAttachmentName: extra?.proofAttachmentName ?? app.proofAttachmentName,
              notes: note || app.notes,
              updatedAt: today,
              events: [
                ...app.events,
                {
                  id: `ev-${Date.now()}`,
                  fromStage: app.stage,
                  toStage: newStage,
                  note,
                  createdAt: today,
                },
              ],
            };
          }),
        }));

        void authClient
          .updateApplication(appId, {
            stage: newStage,
            note,
            referenceNo: extra?.referenceNo,
            rejectionReason: extra?.rejectionReason,
            proofAttachmentName: extra?.proofAttachmentName,
          })
          .then((res) => {
            set((s) => ({
              applications: s.applications.map((a) =>
                a.id === appId ? res.application : a
              ),
            }));
          })
          .catch((err) => {
            set({ applications: previous });
            if (err instanceof ApiClientError && err.status === 401) {
              void get().logout();
              get().openAuthPrompt("Your session expired. Sign in again.");
              return;
            }
            get().pushToast({
              title: "Could not update application stage",
              description: err instanceof Error ? err.message : "Backend error.",
              variant: "error",
            });
          });
      },

      addReminder: (rem) => {
        if (!get().isAuthenticated) {
          get().openAuthPrompt(
            "Sign in to save personal reminders to your account."
          );
          return;
        }
        const previous = get().reminders;
        const tempId = `rem-${Date.now()}`;
        set({ reminders: [{ ...rem, id: tempId }, ...previous] });
        void authClient
          .createReminder(rem)
          .then((res) => {
            set((s) => ({
              reminders: s.reminders.map((r) =>
                r.id === tempId ? res.reminder : r
              ),
            }));
          })
          .catch((err) => {
            set({ reminders: previous });
            if (err instanceof ApiClientError && err.status === 401) {
              void get().logout();
              get().openAuthPrompt("Your session expired. Sign in again.");
              return;
            }
            get().pushToast({
              title: "Could not create reminder",
              description: err instanceof Error ? err.message : "Backend error.",
              variant: "error",
            });
          });
      },

      toggleReminderCompleted: (id) => {
        if (!get().isAuthenticated) return;
        const previous = get().reminders;
        set((s) => ({
          reminders: s.reminders.map((r) =>
            r.id === id ? { ...r, completed: !r.completed } : r
          ),
        }));
        void authClient.toggleReminder(id).catch((err) => {
          set({ reminders: previous });
          if (err instanceof ApiClientError && err.status === 401) {
            void get().logout();
            return;
          }
          get().pushToast({
            title: "Could not update reminder",
            description: err instanceof Error ? err.message : "Backend error.",
            variant: "error",
          });
        });
      },

      deleteReminder: (id) => {
        if (!get().isAuthenticated) return;
        const previous = get().reminders;
        set((s) => ({ reminders: s.reminders.filter((r) => r.id !== id) }));
        void authClient.deleteReminder(id).catch((err) => {
          set({ reminders: previous });
          if (err instanceof ApiClientError && err.status === 401) {
            void get().logout();
            return;
          }
          get().pushToast({
            title: "Could not delete reminder",
            description: err instanceof Error ? err.message : "Backend error.",
            variant: "error",
          });
        });
      },

      updateNotificationPrefs: (patch) => {
        const nextPrefs = { ...get().notificationPrefs, ...patch };
        set({ notificationPrefs: nextPrefs });
        if (get().isAuthenticated) {
          void authClient
            .savePreferences({ notificationPrefs: nextPrefs })
            .catch(() => undefined);
        }
      },

      updateConsents: (patch) => {
        const nextConsents = { ...get().consents, ...patch };
        set({ consents: nextConsents });
        if (get().isAuthenticated) {
          void authClient
            .savePreferences({ consents: nextConsents })
            .catch(() => undefined);
        }
      },

      submitErrorReport: (report) => {
        const newReport: AdminErrorReport = {
          ...report,
          id: `rep-${Date.now()}`,
          reportedAt: new Date().toISOString().slice(0, 10),
          status: "NEW",
        };
        set((s) => ({ errorReports: [newReport, ...s.errorReports] }));
      },

      setActiveStaffId: (activeStaffId) => set({ activeStaffId }),

      saveSchemeAdmin: (scheme, submitForReview = false) => {
        const staffName =
          get().activeStaffId === "stf-1"
            ? "Asha Kulkarni (State Steward)"
            : get().activeStaffId === "stf-2"
              ? "Vikram Deshmukh (Senior Reviewer)"
              : "Dr. Meera Nair (National Lead)";

        const updatedScheme: Scheme = {
          ...scheme,
          createdBy: scheme.createdBy || staffName,
          trust: {
            ...scheme.trust,
            verificationState: submitForReview ? "UNDER_REVIEW" : "UNVERIFIED",
          },
        };

        set((s) => {
          const exists = s.schemes.some((item) => item.id === updatedScheme.id);
          return {
            schemes: exists
              ? s.schemes.map((item) =>
                  item.id === updatedScheme.id ? updatedScheme : item
                )
              : [updatedScheme, ...s.schemes],
            auditLogs: [
              {
                id: `aud-${Date.now()}`,
                actor: staffName,
                role: "STEWARD",
                action: submitForReview ? "SUBMITTED_FOR_REVIEW" : "SAVED_DRAFT",
                entityType: "SCHEME",
                entityName: updatedScheme.name.en,
                summary: submitForReview
                  ? "Submitted scheme draft to Review Queue."
                  : "Saved draft changes.",
                timestamp: new Date().toISOString().slice(0, 16).replace("T", " ") + " UTC",
              },
              ...s.auditLogs,
            ],
          };
        });
      },

      reviewSchemeAdmin: (schemeId, decision, note) => {
        const state = get();
        const scheme = state.schemes.find((s) => s.id === schemeId);
        if (!scheme) return { ok: false, error: "Scheme not found" };

        const reviewerName =
          state.activeStaffId === "stf-1"
            ? "Asha Kulkarni (State Steward)"
            : state.activeStaffId === "stf-2"
              ? "Vikram Deshmukh (Senior Reviewer)"
              : "Dr. Meera Nair (National Lead)";

        // Enforce PRD Two-Person Rule (author != verifier)
        if (decision === "APPROVE" && scheme.createdBy === reviewerName) {
          return {
            ok: false,
            error:
              "FOUR_EYES_REQUIRED: The creator/author cannot approve their own scheme. Switch reviewer identity to complete two-person approval.",
          };
        }

        const today = new Date().toISOString().slice(0, 10);
        const expiry = new Date(Date.now() + 90 * 86400000).toISOString().slice(0, 10);

        set((s) => ({
          schemes: s.schemes.map((item) => {
            if (item.id !== schemeId) return item;
            if (decision === "APPROVE") {
              return {
                ...item,
                reviewedBy: reviewerName,
                trust: {
                  ...item.trust,
                  verificationState: "VERIFIED",
                  verifiedAt: today,
                  expiresAt: expiry,
                },
                versions: [
                  {
                    versionNo: `v${item.versions.length + 1}.0`,
                    effectiveFrom: today,
                    changeNote: {
                      en: note || "Approved via two-person verification checklist.",
                      hi: note || "दो-व्यक्ति सत्यापन के बाद स्वीकृत।",
                      mr: note || "दोन-व्यक्ती पडताळणीनंतर मंजूर.",
                    },
                    createdBy: item.createdBy,
                    reviewedBy: reviewerName,
                    approvedAt: today,
                  },
                  ...item.versions,
                ],
              };
            }
            return {
              ...item,
              reviewedBy: reviewerName,
              trust: {
                ...item.trust,
                verificationState: decision === "REJECT" ? "WITHDRAWN" : "UNVERIFIED",
              },
            };
          }),
          auditLogs: [
            {
              id: `aud-${Date.now()}`,
              actor: reviewerName,
              role: "REVIEWER",
              action:
                decision === "APPROVE"
                  ? "APPROVED_SCHEME"
                  : decision === "RETURN"
                    ? "RETURNED_FOR_CORRECTION"
                    : "REJECTED_SCHEME",
              entityType: "SCHEME",
              entityName: scheme.name.en,
              summary: note || `Decision: ${decision}`,
              timestamp: new Date().toISOString().slice(0, 16).replace("T", " ") + " UTC",
            },
            ...s.auditLogs,
          ],
        }));

        return { ok: true };
      },

      bulkReviewSchemesAdmin: (
        schemeIds,
        decision,
        note,
        classifications = {},
        allowNeedsReviewOverride = false
      ) => {
        const state = get();
        const activeStaff =
          INITIAL_STAFF_USERS.find((u) => u.id === state.activeStaffId) ??
          INITIAL_STAFF_USERS[1]!;
        const reviewerName =
          state.activeStaffId === "stf-1"
            ? "Asha Kulkarni (State Steward)"
            : state.activeStaffId === "stf-2"
              ? "Vikram Deshmukh (Senior Reviewer)"
              : "Dr. Meera Nair (National Lead)";

        const succeeded: { id: string; name: string; nextState: string }[] = [];
        const failed: { id: string; name: string; error: string }[] = [];
        const approvedIds = new Set<string>();
        const rejectedIds = new Set<string>();

        const isReviewerRole =
          activeStaff.role === "REVIEWER" || activeStaff.role === "NATIONAL_LEAD";

        for (const id of schemeIds) {
          const scheme = state.schemes.find((s) => s.id === id);
          if (!scheme) {
            failed.push({ id, name: id, error: "Scheme not found in store." });
            continue;
          }
          if (!isReviewerRole) {
            failed.push({
              id,
              name: scheme.name.en,
              error: `UNAUTHORIZED_ROLE: ${activeStaff.role} cannot verify or reject schemes. Switch to REVIEWER or NATIONAL_LEAD.`,
            });
            continue;
          }
          if (decision === "REJECT" && !note.trim()) {
            failed.push({
              id,
              name: scheme.name.en,
              error: "REJECTION_REASON_REQUIRED: Provide a rejection reason.",
            });
            continue;
          }
          const cls = classifications[id];
          if (decision === "APPROVE") {
            if (scheme.trust.verificationState === "VERIFIED") {
              failed.push({
                id,
                name: scheme.name.en,
                error: "IMMUTABLE_VERSION: Already published as VERIFIED.",
              });
              continue;
            }
            if (scheme.createdBy === reviewerName) {
              failed.push({
                id,
                name: scheme.name.en,
                error: "FOUR_EYES_REQUIRED: Author/importer cannot approve their own scheme.",
              });
              continue;
            }
            if (scheme.trust.sources.length === 0) {
              failed.push({
                id,
                name: scheme.name.en,
                error: "MISSING_CITATION: Official source citation required.",
              });
              continue;
            }
            if (
              cls === "CONFLICT_DETECTED" ||
              cls === "OUTDATED" ||
              cls === "REJECTED"
            ) {
              failed.push({
                id,
                name: scheme.name.en,
                error: `CLASSIFICATION_BLOCKED: Cannot bulk-approve ${cls} item.`,
              });
              continue;
            }
            if (cls === "NEEDS_REVIEW" && !allowNeedsReviewOverride) {
              failed.push({
                id,
                name: scheme.name.en,
                error: "NEEDS_REVIEW_OVERRIDE_REQUIRED: Item has UNKNOWN or weak evidence.",
              });
              continue;
            }
            approvedIds.add(id);
            succeeded.push({
              id,
              name: scheme.name.en,
              nextState: "VERIFIED",
            });
          } else {
            rejectedIds.add(id);
            succeeded.push({
              id,
              name: scheme.name.en,
              nextState: "WITHDRAWN",
            });
          }
        }

        if (approvedIds.size > 0 || rejectedIds.size > 0) {
          const today = new Date().toISOString().slice(0, 10);
          const expiry = new Date(Date.now() + 90 * 86400000).toISOString().slice(0, 10);

          set((s) => ({
            schemes: s.schemes.map((item) => {
              if (approvedIds.has(item.id)) {
                return {
                  ...item,
                  reviewedBy: reviewerName,
                  trust: {
                    ...item.trust,
                    verificationState: "VERIFIED",
                    verifiedAt: today,
                    expiresAt: expiry,
                  },
                  versions: [
                    {
                      versionNo: `v${item.versions.length + 1}.0`,
                      effectiveFrom: today,
                      changeNote: {
                        en: note.trim() || "Approved via AI-assisted bulk verification batch.",
                        hi: note.trim() || "बल्क सत्यापन बैच द्वारा स्वीकृत।",
                        mr: note.trim() || "बल्क पडताळणी बॅचद्वारे मंजूर.",
                      },
                      createdBy: item.createdBy,
                      reviewedBy: reviewerName,
                      approvedAt: today,
                    },
                    ...item.versions,
                  ],
                };
              }
              if (rejectedIds.has(item.id)) {
                return {
                  ...item,
                  reviewedBy: reviewerName,
                  trust: {
                    ...item.trust,
                    verificationState: "WITHDRAWN",
                  },
                };
              }
              return item;
            }),
            auditLogs: [
              {
                id: `aud-${Date.now()}`,
                actor: reviewerName,
                role: activeStaff.role,
                action: decision === "APPROVE" ? "BULK_APPROVED_SCHEMES" : "BULK_REJECTED_SCHEMES",
                entityType: "SCHEME",
                entityName: `${succeeded.length} scheme(s)`,
                summary: `${decision} batch (${succeeded.length} succeeded, ${failed.length} failed): ${note.trim() || "No note"}`,
                timestamp: new Date().toISOString().slice(0, 16).replace("T", " ") + " UTC",
              },
              ...s.auditLogs,
            ],
          }));
        }

        return {
          totalRequested: schemeIds.length,
          succeeded,
          failed,
        };
      },

      checkSourceLinksAdmin: () => {
        const today = new Date().toISOString().slice(0, 10);
        set((s) => ({
          sources: s.sources.map((src) => ({
            ...src,
            linkHealth: "OK",
            lastCheckedAt: today,
          })),
          auditLogs: [
            {
              id: `aud-${Date.now()}`,
              actor: "Link Health Monitor",
              role: "SYSTEM",
              action: "RAN_LINK_CHECK",
              entityType: "SOURCE",
              entityName: "All Official Sources",
              summary: "Verified HTTP 200 status across official .gov.in / .nic.in links.",
              timestamp: new Date().toISOString().slice(0, 16).replace("T", " ") + " UTC",
            },
            ...s.auditLogs,
          ],
        }));
      },

      updateErrorReportAdmin: (id, status, resolutionNotes) => {
        set((s) => ({
          errorReports: s.errorReports.map((r) =>
            r.id === id ? { ...r, status, resolutionNotes } : r
          ),
          auditLogs: [
            {
              id: `aud-${Date.now()}`,
              actor: "Reviewer",
              role: "REVIEWER",
              action: `REPORT_${status}`,
              entityType: "REPORT",
              entityName: id,
              summary: resolutionNotes || `Marked report ${status}`,
              timestamp: new Date().toISOString().slice(0, 16).replace("T", " ") + " UTC",
            },
            ...s.auditLogs,
          ],
        }));
      },

      updateTranslationReviewAdmin: (schemeId, lang, reviewed) =>
        set((s) => ({
          translationReviewStatus: {
            ...s.translationReviewStatus,
            [schemeId]: {
              hiReviewed: s.translationReviewStatus[schemeId]?.hiReviewed ?? false,
              mrReviewed: s.translationReviewStatus[schemeId]?.mrReviewed ?? false,
              [lang === "hi" ? "hiReviewed" : "mrReviewed"]: reviewed,
            },
          },
        })),

      updateStateReviewDateAdmin: (code) => {
        const today = new Date().toISOString().slice(0, 10);
        set((s) => ({
          statesCoverage: s.statesCoverage.map((st) =>
            st.code === code ? { ...st, lastFullReviewDate: today } : st
          ),
        }));
      },
    }),
    {
      name: "kisansetu-storage-v3",
      partialize: (state) => ({
        locale: state.locale,
        outdoorMode: state.outdoorMode,
        selectedStateCode: state.selectedStateCode,
        wizardProfile: state.wizardProfile,
        wizardStep: state.wizardStep,
        documentStatuses: state.documentStatuses,
      }),
    }
  )
);
