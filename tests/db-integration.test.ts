import { after, before, describe, it } from "node:test";
import assert from "node:assert/strict";
import { eq, sql } from "drizzle-orm";
import { drizzle } from "drizzle-orm/node-postgres";
import type { Pool } from "pg";
import { createPoolFromUrl } from "@/db";
import * as schema from "@/db/schema";
import {
  departments,
  schemes,
  sources,
  states,
  users,
} from "@/db/schema";
import { DrizzleAuthRepository } from "@/services/auth/authRepository";
import {
  authenticateWithGoogleProfile,
  getAuthenticatedUserFromToken,
  logoutSessionByToken,
  requestOtpChallenge,
  verifyOtpAndAuthenticate,
} from "@/services/auth/authService";
import {
  createReminderForUser,
  createTrackedApplicationForUser,
  getAuthenticatedUserData,
  recordEligibilityHistoryForUser,
  recordRecentlyViewedForUser,
  toggleSavedSchemeForUser,
  updatePreferencesForUser,
} from "@/services/auth/userDataService";
import { DrizzlePublicDataRepository } from "@/services/schemes/publicSchemeRepository";
import { DrizzleSourceManagementRepository } from "@/services/sources/sourceService";
import {
  DrizzleImportPipelineRepository,
  executeImportBatch,
  reviewImportedVersion,
} from "@/integrations/government/shared/importService";
import { ImmutableVersionError, TwoPersonRuleError } from "@/services/schemes/schemeService";

const TEST_DB_URL = process.env.TEST_DATABASE_URL?.trim();

describe(
  "Live PostgreSQL Integration Suite (requires TEST_DATABASE_URL)",
  { skip: !TEST_DB_URL },
  () => {
    let pool: Pool;
    let db: ReturnType<typeof drizzle<typeof schema>>;

    before(() => {
      pool = createPoolFromUrl(TEST_DB_URL!);
      db = drizzle(pool, { schema });
    });

    after(async () => {
      await pool.end();
    });

    it("verifies database schema tables, enums, triggers, and reference data", async () => {
      const tbls = await pool.query<{ tablename: string }>(
        "SELECT tablename FROM pg_tables WHERE schemaname = 'public'"
      );
      const tblSet = new Set(tbls.rows.map((r) => r.tablename));
      for (const expected of [
        "users",
        "auth_identities",
        "otp_challenges",
        "user_sessions",
        "user_profiles",
        "saved_schemes",
        "recently_viewed_schemes",
        "eligibility_history",
        "tracked_applications",
        "user_reminders",
        "schemes",
        "scheme_versions",
        "sources",
        "citations",
        "external_scheme_records",
        "sync_runs",
        "import_audit_items",
      ]) {
        assert.ok(tblSet.has(expected), `Missing table ${expected}`);
      }

      const stRows = await db.select().from(states);
      assert.equal(stRows.length, 36);
    });

    it("persists auth, OTP, sessions, identity linking, and user data across logout/login in PostgreSQL", async () => {
      const authRepo = new DrizzleAuthRepository(() => db);
      const email = `pg-test-${Date.now()}@example.com`;
      let otp = "";
      let userId: string | null = null;

      try {
        await requestOtpChallenge(
          { channel: "EMAIL", email, ipAddress: "127.0.0.1" },
          {
            repo: authRepo,
            emailProvider: {
              name: "pg-test",
              mode: "LIVE",
              async sendOtp(p) {
                otp = p.otp;
                return { provider: "pg-test", mode: "LIVE" };
              },
            },
            sessionSecret: "pg-integration-secret-32-chars-minimum",
          }
        );

        const login1 = await verifyOtpAndAuthenticate(
          {
            channel: "EMAIL",
            email,
            otp,
            ipAddress: "127.0.0.1",
            userAgent: "pg-test",
          },
          {
            repo: authRepo,
            sessionSecret: "pg-integration-secret-32-chars-minimum",
          }
        );
        userId = login1.user.id;
        assert.ok(login1.rawSessionToken);

        await toggleSavedSchemeForUser(
          userId,
          { schemeId: "sch-pmkisan", schemeSlug: "pm-kisan" },
          { repo: authRepo }
        );
        await recordRecentlyViewedForUser(
          userId,
          {
            schemeId: "sch-pmkisan",
            schemeSlug: "pm-kisan",
            schemeName: { en: "PM-KISAN", hi: "PM-KISAN", mr: "PM-KISAN" },
          },
          { repo: authRepo }
        );
        await recordEligibilityHistoryForUser(
          userId,
          {
            profileSnapshot: { stateCode: "MH", activities: ["FOOD_GRAINS"] },
            rulesetVersion: "v1.0",
            summaryCounts: { LIKELY: 1 },
            matchedSchemeSlugs: ["pm-kisan"],
          },
          { repo: authRepo }
        );
        await createTrackedApplicationForUser(
          userId,
          {
            schemeId: "sch-pmkisan",
            schemeSlug: "pm-kisan",
            schemeName: { en: "PM-KISAN", hi: "PM-KISAN", mr: "PM-KISAN" },
            stage: "APPLIED",
            nextAction: "Track status",
          },
          { repo: authRepo }
        );
        await createReminderForUser(
          userId,
          {
            title: "Verify passbook",
            dueDate: "2026-12-30",
            type: "DOCUMENT",
            channel: "IN_APP",
            completed: false,
          },
          { repo: authRepo }
        );
        await updatePreferencesForUser(
          userId,
          { locale: "mr", outdoorMode: true },
          { repo: authRepo }
        );

        // Logout revokes session
        await logoutSessionByToken(login1.rawSessionToken!, { repo: authRepo });
        const afterLogout = await getAuthenticatedUserFromToken(
          login1.rawSessionToken!,
          { repo: authRepo }
        );
        assert.equal(afterLogout, null);

        // Re-login via Google with same verified email links without duplicate account
        const login2 = await authenticateWithGoogleProfile(
          {
            profile: {
              sub: `g-${Date.now()}`,
              email,
              emailVerified: true,
              name: "PG Test Farmer",
              picture: null,
            },
            mode: "login",
            ipAddress: "127.0.0.1",
            userAgent: "pg-test",
          },
          { repo: authRepo }
        );
        assert.equal(login2.user.id, userId);

        const persisted = await getAuthenticatedUserData(userId, {
          repo: authRepo,
        });
        assert.deepEqual(persisted.savedSchemeIds, ["sch-pmkisan"]);
        assert.equal(persisted.recentlyViewed.length, 1);
        assert.equal(persisted.eligibilityHistory.length, 1);
        assert.equal(persisted.applications.length, 1);
        assert.equal(persisted.reminders.length, 1);
        assert.equal(persisted.locale, "mr");
        assert.equal(persisted.outdoorMode, true);
      } finally {
        if (userId) {
          await db.delete(users).where(eq(users.id, userId));
        }
      }
    });

    it("persists imported schemes, enforces two-person rule & immutability, and serves only verified schemes publicly", async () => {
      const getTestDb = () => db;
      const importRepo = new DrizzleImportPipelineRepository(getTestDb);
      const publicRepo = new DrizzlePublicDataRepository(getTestDb);
      const sourceRepo = new DrizzleSourceManagementRepository(getTestDb);

      const suffix = Date.now();
      let createdSchemeId: string | null = null;
      let createdSourceId: string | null = null;

      try {
        const importRes = await executeImportBatch(
          [
            {
              sourceSystem: "MYSCHEME",
              externalSchemeId: `pg-ext-${suffix}`,
              proposedSlug: `pg-test-scheme-${suffix}`,
              normalizedName: `pg test scheme ${suffix}`,
              name: {
                en: `PG Test Scheme ${suffix}`,
                hi: `PG Test Scheme ${suffix}`,
                mr: `PG Test Scheme ${suffix}`,
              },
              shortBenefit: { en: "Benefit", hi: "Benefit", mr: "Benefit" },
              summary30Sec: { en: "Summary", hi: "Summary", mr: "Summary" },
              whoIsItFor: { en: "Farmers", hi: "Farmers", mr: "Farmers" },
              benefitsDescription: { en: "Benefit desc", hi: "Benefit desc", mr: "Benefit desc" },
              jurisdiction: { level: "CENTRAL" },
              departmentName: { en: "MoA GoI", hi: "MoA GoI", mr: "MoA GoI" },
              officialDepartmentDomain: "agricoop.gov.in",
              sectors: ["income-support"],
              benefitType: "SUBSIDY",
              maxBenefitInr: 10000,
              eligibilitySummary: { en: "All", hi: "All", mr: "All" },
              eligibilityCriteria: [],
              documents: [],
              applicationSteps: [],
              faqs: [],
              benefitsBreakdown: [],
              tags: ["pg-test"],
              rawPayload: { id: suffix },
              provenance: {
                sourceSystem: "MYSCHEME",
                externalSchemeId: `pg-ext-${suffix}`,
                sourceTitle: "PG Test Source",
                publisher: "MoA GoI",
                sourceKind: "PORTAL",
                sourceUrl: `https://myscheme.gov.in/schemes/pg-test-${suffix}`,
                sourcePublishedAt: null,
                retrievedAt: new Date().toISOString(),
                importedAt: new Date().toISOString(),
                contentHash: `hash-${suffix}`,
                authoritativeLanguage: "en",
                translationReviewRequired: false,
                allowlisted: true,
              },
            },
          ],
          {
            sourceSystem: "MYSCHEME",
            triggeredBy: "pg-steward-1",
            initialState: "UNVERIFIED",
          },
          importRepo
        );

        const item = importRes.items[0]!;
        createdSchemeId = item.schemeId;
        createdSourceId = item.sourceId;
        assert.equal(item.action, "CREATED_UNVERIFIED");

        // Must NOT be visible publicly while UNVERIFIED
        const pubBefore = await publicRepo.listVerifiedSchemes(new Date());
        assert.equal(
          pubBefore.schemes.some((s) => s.id === createdSchemeId),
          false
        );

        // Self-approval blocked
        await assert.rejects(
          () =>
            reviewImportedVersion(
              {
                versionId: item.versionId!,
                reviewerId: "pg-steward-1",
                reviewerRole: "REVIEWER",
                decision: "APPROVE",
              },
              importRepo
            ),
          (err) => err instanceof TwoPersonRuleError
        );

        // Second reviewer approves
        const approved = await reviewImportedVersion(
          {
            versionId: item.versionId!,
            reviewerId: "pg-reviewer-2",
            reviewerRole: "REVIEWER",
            decision: "APPROVE",
            expiresInDays: 30,
          },
          importRepo
        );
        assert.equal(approved.verificationState, "VERIFIED");
        assert.equal(approved.isImmutable, true);

        // Now visible publicly
        const pubAfter = await publicRepo.listVerifiedSchemes(new Date());
        assert.equal(
          pubAfter.schemes.some((s) => s.id === createdSchemeId),
          true
        );

        // Immutable version cannot be mutated in service or raw SQL
        await assert.rejects(
          () =>
            reviewImportedVersion(
              {
                versionId: item.versionId!,
                reviewerId: "pg-reviewer-2",
                reviewerRole: "REVIEWER",
                decision: "RETURN",
              },
              importRepo
            ),
          (err) => err instanceof ImmutableVersionError
        );

        await assert.rejects(() =>
          db.execute(
            sql`UPDATE scheme_versions SET rejection_reason = 'hack' WHERE id = ${item.versionId}`
          )
        );

        const cits = await sourceRepo.listCitations(
          "SCHEME_VERSION",
          item.versionId!
        );
        assert.equal(cits.length, 1);
      } finally {
        if (createdSchemeId) {
          await db.delete(schemes).where(eq(schemes.id, createdSchemeId));
        }
        if (createdSourceId) {
          await db.delete(sources).where(eq(sources.id, createdSourceId));
        }
        await db
          .delete(departments)
          .where(eq(departments.slug, "myscheme-agricoop-gov-in"))
          .catch(() => undefined);
      }
    });
  }
);
