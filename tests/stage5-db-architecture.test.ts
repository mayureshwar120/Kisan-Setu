import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { NextRequest } from "next/server";
import {
  handleAuthSessionRequest,
  handleLogoutRequest,
  handleMeApplicationsCreateRequest,
  handleMeDataGetRequest,
  handleMeEligibilityHistoryRequest,
  handleMePreferencesPatchRequest,
  handleMeRecentlyViewedRequest,
  handleMeRemindersCreateRequest,
  handleMeSavedSchemeToggleRequest,
  handleOtpRequest,
  handleOtpVerifyRequest,
  type AuthRouteDeps,
} from "@/lib/api/authRouteHandlers";
import {
  handleCoverageRequest,
  handleEligibilityEvaluateRequest,
  handleHealthRequest,
  handleSchemeDetailRequest,
  handleSchemesListRequest,
  handleSearchSuggestRequest,
  handleStatesRequest,
} from "@/lib/api/routeHandlers";
import { SESSION_COOKIE_NAME } from "@/lib/auth/session";
import type { PublicDataRepository } from "@/services/schemes/publicSchemeRepository";
import {
  reviewImportedVersion,
  type ImportPipelineRepository,
} from "@/integrations/government/shared/importService";
import { ImmutableVersionError } from "@/services/schemes/schemeService";
import { registerSource, addCitation, listEntityCitations } from "@/services/sources/sourceService";
import { InMemoryAuthRepository } from "./helpers/mockAuthRepository";
import { InMemorySourceManagementRepository } from "./helpers/mockRepositories";

const MIGRATIONS_DIR = resolve(process.cwd(), "src/db/migrations");

function extractCookieValue(
  setCookieHeader: string | null,
  cookieName: string
): string | null {
  if (!setCookieHeader) return null;
  const match = setCookieHeader.match(new RegExp(`${cookieName}=([^;]+)`));
  return match?.[1] ?? null;
}

describe("Stage 5: Migration & Schema Consistency Audit", () => {
  it("contains sequential non-destructive migrations 0000..0007 covering all 38 tables, 20 enums, immutability trigger, and Supabase RLS lockdown", () => {
    const journalPath = resolve(MIGRATIONS_DIR, "meta/_journal.json");
    assert.ok(existsSync(journalPath), "Migration journal must exist");
    const journal = JSON.parse(readFileSync(journalPath, "utf8")) as {
      entries: { idx: number; tag: string }[];
    };

    assert.equal(journal.entries.length, 8);
    assert.deepEqual(
      journal.entries.map((e) => e.tag),
      [
        "0000_fixed_cloak",
        "0001_scheme_version_immutability",
        "0002_hard_groot",
        "0003_burly_bastion",
        "0004_fantastic_champions",
        "0005_admin_totp_auth",
        "0006_supabase_rls_lockdown",
        "0007_fix_default_privileges",
      ]
    );

    const allSql = journal.entries
      .map((entry) => {
        const sqlPath = resolve(MIGRATIONS_DIR, `${entry.tag}.sql`);
        assert.ok(existsSync(sqlPath), `Missing SQL file ${entry.tag}.sql`);
        return readFileSync(sqlPath, "utf8");
      })
      .join("\n");

    // Ensure no accidental destructive table drops or truncates
    assert.equal(/\bDROP\s+TABLE\b/i.test(allSql), false);
    assert.equal(/\bTRUNCATE\b/i.test(allSql), false);

    // Ensure immutability trigger & updated trigger function exist
    assert.ok(
      allSql.includes("trg_prevent_immutable_scheme_version_edit"),
      "Missing immutability trigger"
    );
    assert.ok(
      allSql.includes("NEW.rejection_reason IS DISTINCT FROM OLD.rejection_reason"),
      "Updated immutability trigger must protect rejection_reason"
    );
    assert.ok(
      allSql.includes("NEW.field_reviews IS DISTINCT FROM OLD.field_reviews"),
      "Updated immutability trigger must protect field_reviews"
    );

    // Verify all 38 tables are created across migrations
    const createdTables = new Set(
      Array.from(allSql.matchAll(/CREATE TABLE "([^"]+)"/g)).map((m) => m[1])
    );
    assert.equal(createdTables.size, 38);

    // Verify all 20 enum types are created across migrations
    const createdEnums = new Set(
      Array.from(allSql.matchAll(/CREATE TYPE "public"\."([^"]+)" AS ENUM/g)).map(
        (m) => m[1]
      )
    );
    assert.equal(createdEnums.size, 20);

    // Verify 0006_supabase_rls_lockdown enables default-deny RLS and revokes anon/authenticated/PUBLIC access
    const rlsSql = readFileSync(
      resolve(MIGRATIONS_DIR, "0006_supabase_rls_lockdown.sql"),
      "utf8"
    );
    assert.ok(rlsSql.includes("ENABLE ROW LEVEL SECURITY"));
    assert.equal(/\bCREATE\s+POLICY\b/i.test(rlsSql), false);
    assert.ok(rlsSql.includes("REVOKE ALL ON ALL TABLES IN SCHEMA public FROM PUBLIC"));
    assert.ok(rlsSql.includes("REVOKE ALL ON ALL SEQUENCES IN SCHEMA public FROM PUBLIC"));
    assert.ok(rlsSql.includes("REVOKE ALL ON ALL ROUTINES IN SCHEMA public FROM PUBLIC"));
    assert.ok(rlsSql.includes("'anon', 'authenticated'"));
    assert.ok(rlsSql.includes("ALTER DEFAULT PRIVILEGES FOR ROLE"));
    assert.ok(rlsSql.includes("supabase_admin"));
    assert.ok(rlsSql.includes("postgres"));

    // Verify 0007_fix_default_privileges revokes postgres default privileges without skipping postgres or altering supabase_admin
    const defPrivSql = readFileSync(
      resolve(MIGRATIONS_DIR, "0007_fix_default_privileges.sql"),
      "utf8"
    );
    assert.ok(
      defPrivSql.includes(
        "ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public REVOKE ALL ON TABLES FROM PUBLIC"
      )
    );
    assert.ok(
      defPrivSql.includes(
        "ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public REVOKE ALL ON SEQUENCES FROM PUBLIC"
      )
    );
    assert.ok(
      defPrivSql.includes(
        "ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public REVOKE ALL ON FUNCTIONS FROM PUBLIC"
      )
    );
    assert.ok(
      defPrivSql.includes(
        "ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public REVOKE ALL ON TABLES FROM %I"
      )
    );
    assert.ok(
      defPrivSql.includes(
        "ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public REVOKE ALL ON SEQUENCES FROM %I"
      )
    );
    assert.ok(
      defPrivSql.includes(
        "ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public REVOKE ALL ON FUNCTIONS FROM %I"
      )
    );
    assert.equal(
      /ALTER\s+DEFAULT\s+PRIVILEGES\s+FOR\s+ROLE\s+supabase_admin/i.test(defPrivSql),
      false
    );
  });
});

describe("Stage 5: User Data Persistence Across Logout & Re-Login", () => {
  it("persists saved schemes, recently viewed, eligibility history, applications, reminders, and preferences across logout/login", async () => {
    const repo = new InMemoryAuthRepository();
    const sentEmails: string[] = [];
    const nowRef = { current: new Date("2026-12-05T14:00:00Z") };

    const deps: AuthRouteDeps = {
      repo,
      emailProvider: {
        name: "stage5-test",
        mode: "LIVE",
        async sendOtp(p) {
          sentEmails.push(p.otp);
          return { provider: "stage5-test", mode: "LIVE" };
        },
      },
      nodeEnv: "test",
      now: () => nowRef.current,
      sessionSecret: "stage5-test-secret-minimum-32-characters-long",
    };

    // 1. Login 1
    await handleOtpRequest(
      new NextRequest("http://localhost:3000/api/v1/auth/otp/request", {
        method: "POST",
        body: JSON.stringify({ channel: "EMAIL", email: "farmer@example.com" }),
      }),
      deps
    );
    const login1Res = await handleOtpVerifyRequest(
      new NextRequest("http://localhost:3000/api/v1/auth/otp/verify", {
        method: "POST",
        body: JSON.stringify({
          channel: "EMAIL",
          email: "farmer@example.com",
          otp: sentEmails[0]!,
        }),
      }),
      deps
    );
    const token1 = extractCookieValue(
      login1Res.headers.get("set-cookie"),
      SESSION_COOKIE_NAME
    )!;

    // 2. Save personal data
    await handleMeSavedSchemeToggleRequest(
      new NextRequest("http://localhost:3000/api/v1/me/saved-schemes", {
        method: "POST",
        headers: { cookie: `${SESSION_COOKIE_NAME}=${token1}` },
        body: JSON.stringify({ schemeId: "sch-pmkisan", schemeSlug: "pm-kisan" }),
      }),
      deps
    );
    await handleMeRecentlyViewedRequest(
      new NextRequest("http://localhost:3000/api/v1/me/recently-viewed", {
        method: "POST",
        headers: { cookie: `${SESSION_COOKIE_NAME}=${token1}` },
        body: JSON.stringify({
          schemeId: "sch-pmkisan",
          schemeSlug: "pm-kisan",
          schemeName: { en: "PM-KISAN", hi: "PM-KISAN", mr: "PM-KISAN" },
        }),
      }),
      deps
    );
    await handleMeEligibilityHistoryRequest(
      new NextRequest("http://localhost:3000/api/v1/me/eligibility-history", {
        method: "POST",
        headers: { cookie: `${SESSION_COOKIE_NAME}=${token1}` },
        body: JSON.stringify({
          profileSnapshot: { stateCode: "MH", activities: ["FOOD_GRAINS"] },
          rulesetVersion: "v1.0",
          summaryCounts: { LIKELY: 1 },
          matchedSchemeSlugs: ["pm-kisan"],
        }),
      }),
      deps
    );
    await handleMeApplicationsCreateRequest(
      new NextRequest("http://localhost:3000/api/v1/me/applications", {
        method: "POST",
        headers: { cookie: `${SESSION_COOKIE_NAME}=${token1}` },
        body: JSON.stringify({
          schemeId: "sch-pmkisan",
          schemeSlug: "pm-kisan",
          schemeName: { en: "PM-KISAN", hi: "PM-KISAN", mr: "PM-KISAN" },
          stage: "APPLIED",
          nextAction: "Follow up",
        }),
      }),
      deps
    );
    await handleMeRemindersCreateRequest(
      new NextRequest("http://localhost:3000/api/v1/me/reminders", {
        method: "POST",
        headers: { cookie: `${SESSION_COOKIE_NAME}=${token1}` },
        body: JSON.stringify({
          title: "Check NPCI",
          dueDate: "2026-12-25",
          type: "DOCUMENT",
          channel: "IN_APP",
        }),
      }),
      deps
    );
    await handleMePreferencesPatchRequest(
      new NextRequest("http://localhost:3000/api/v1/me/preferences", {
        method: "PATCH",
        headers: { cookie: `${SESSION_COOKIE_NAME}=${token1}` },
        body: JSON.stringify({
          locale: "hi",
          outdoorMode: true,
          wizardProfile: { name: "Asha", stateCode: "MH", activities: ["FOOD_GRAINS"] },
        }),
      }),
      deps
    );

    // 3. Logout
    const logoutRes = await handleLogoutRequest(
      new NextRequest("http://localhost:3000/api/v1/auth/logout", {
        method: "POST",
        headers: { cookie: `${SESSION_COOKIE_NAME}=${token1}` },
      }),
      deps
    );
    assert.equal(logoutRes.status, 200);

    const sessionWhileOut = await (
      await handleAuthSessionRequest(
        new NextRequest("http://localhost:3000/api/v1/auth/session", {
          headers: { cookie: `${SESSION_COOKIE_NAME}=${token1}` },
        }),
        deps
      )
    ).json();
    assert.equal(sessionWhileOut.authenticated, false);

    // 4. Re-login after cooldown
    nowRef.current = new Date("2026-12-05T14:02:00Z");
    await handleOtpRequest(
      new NextRequest("http://localhost:3000/api/v1/auth/otp/request", {
        method: "POST",
        body: JSON.stringify({ channel: "EMAIL", email: "farmer@example.com" }),
      }),
      deps
    );
    const login2Res = await handleOtpVerifyRequest(
      new NextRequest("http://localhost:3000/api/v1/auth/otp/verify", {
        method: "POST",
        body: JSON.stringify({
          channel: "EMAIL",
          email: "farmer@example.com",
          otp: sentEmails[1]!,
        }),
      }),
      deps
    );
    const token2 = extractCookieValue(
      login2Res.headers.get("set-cookie"),
      SESSION_COOKIE_NAME
    )!;

    // 5. Verify all saved personal data is still present
    const syncedRes = await handleMeDataGetRequest(
      new NextRequest("http://localhost:3000/api/v1/me/data", {
        headers: { cookie: `${SESSION_COOKIE_NAME}=${token2}` },
      }),
      deps
    );
    assert.equal(syncedRes.status, 200);
    const synced = (await syncedRes.json()).data;
    assert.deepEqual(synced.savedSchemeIds, ["sch-pmkisan"]);
    assert.equal(synced.recentlyViewed.length, 1);
    assert.equal(synced.eligibilityHistory.length, 1);
    assert.equal(synced.applications.length, 1);
    assert.equal(synced.reminders.length, 1);
    assert.equal(synced.locale, "hi");
    assert.equal(synced.outdoorMode, true);
    assert.equal(synced.wizardProfile.name, "Asha");
  });
});

describe("Stage 5: Government Scheme Import Immutability & Source Citations", () => {
  it("blocks reviewImportedVersion from mutating an already published immutable version and persists citations", async () => {
    const srcRepo = new InMemorySourceManagementRepository();

    const source = await registerSource(
      {
        title: "Official Scheme Guideline",
        publisher: "MoA GoI",
        kind: "GUIDELINE",
        url: "https://agricoop.gov.in/test.pdf",
        retrievedAt: new Date(),
      },
      srcRepo
    );
    const cit = await addCitation(
      {
        entityType: "SCHEME_VERSION",
        entityId: "11111111-1111-4111-8111-111111111111",
        sourceId: source.id,
        locator: "Section 3.1",
      },
      srcRepo
    );
    assert.equal(cit.sourceId, source.id);
    const listed = await listEntityCitations(
      "SCHEME_VERSION",
      "11111111-1111-4111-8111-111111111111",
      srcRepo
    );
    assert.equal(listed.length, 1);

    const immutableRepoStub = {
      async getVersionById(versionId: string) {
        return {
          versionId,
          schemeId: "sch-1",
          versionNo: "v1.0",
          verificationState: "VERIFIED",
          createdBy: "steward-1",
          reviewedBy: "reviewer-2",
          verifiedAt: new Date(),
          expiresAt: new Date(Date.now() + 86_400_000),
          rejectionReason: null,
          fieldReviews: [],
          previousVersionId: null,
          isImmutable: true,
          createdAt: new Date(),
        };
      },
    } as unknown as ImportPipelineRepository;

    await assert.rejects(
      () =>
        reviewImportedVersion(
          {
            versionId: "ver-immut-1",
            reviewerId: "reviewer-2",
            reviewerRole: "REVIEWER",
            decision: "REJECT",
            rejectionReason: "Attempted post-publish mutation",
          },
          immutableRepoStub
        ),
      (err) => err instanceof ImmutableVersionError
    );
  });
});

describe("Stage 5: Graceful Database Unavailability Handling", () => {
  it("returns sanitized 503 DATABASE_UNAVAILABLE across public, auth, and user-data APIs without leaking DB secrets", async () => {
    const dbDownError = Object.assign(
      new Error(
        "connect ECONNREFUSED postgresql://kisansetu:secret_pw@db.neon.internal:5432/kisansetu"
      ),
      { code: "ECONNREFUSED" }
    );

    const failingPublicRepo: PublicDataRepository = {
      listVerifiedSchemes: async () => {
        throw dbDownError;
      },
      getVerifiedSchemeBySlug: async () => {
        throw dbDownError;
      },
      listStatesWithCoverage: async () => {
        throw dbDownError;
      },
      getCoverageOverview: async () => {
        throw dbDownError;
      },
      checkHealth: async () => ({
        configured: true,
        connected: false,
        status: "UNAVAILABLE",
        message: "Database service is currently unreachable.",
      }),
    };

    const publicCalls = [
      handleSchemesListRequest(
        new NextRequest("http://localhost:3000/api/v1/schemes"),
        failingPublicRepo
      ),
      handleSchemeDetailRequest(
        new NextRequest("http://localhost:3000/api/v1/schemes/pm-kisan"),
        "pm-kisan",
        failingPublicRepo
      ),
      handleSearchSuggestRequest(
        new NextRequest("http://localhost:3000/api/v1/search/suggest?q=kisan"),
        failingPublicRepo
      ),
      handleStatesRequest(
        new NextRequest("http://localhost:3000/api/v1/states"),
        failingPublicRepo
      ),
      handleCoverageRequest(
        new NextRequest("http://localhost:3000/api/v1/coverage"),
        failingPublicRepo
      ),
      handleEligibilityEvaluateRequest(
        new NextRequest("http://localhost:3000/api/v1/eligibility/evaluate", {
          method: "POST",
          body: JSON.stringify({ profile: { stateCode: "MH", activities: ["crops"] } }),
        }),
        failingPublicRepo
      ),
    ];

    for (const resPromise of publicCalls) {
      const res = await resPromise;
      assert.equal(res.status, 503);
      const txt = JSON.stringify(await res.json());
      assert.equal(txt.includes("DATABASE_UNAVAILABLE"), true);
      assert.equal(txt.includes("secret_pw"), false);
      assert.equal(txt.includes("db.neon.internal"), false);
    }

    const healthRes = await handleHealthRequest(
      new NextRequest("http://localhost:3000/api/v1/health"),
      failingPublicRepo
    );
    assert.equal(healthRes.status, 200);
    const healthJson = await healthRes.json();
    assert.equal(healthJson.status, "degraded");
    assert.equal(healthJson.database.status, "UNAVAILABLE");

    // Auth OTP request also maps DB failure to sanitized 503
    const failingAuthRepo = new InMemoryAuthRepository();
    failingAuthRepo.getLatestActiveOtpChallenge = async () => {
      throw dbDownError;
    };
    const otpDbDownRes = await handleOtpRequest(
      new NextRequest("http://localhost:3000/api/v1/auth/otp/request", {
        method: "POST",
        body: JSON.stringify({ channel: "EMAIL", email: "farmer@example.com" }),
      }),
      { repo: failingAuthRepo, nodeEnv: "test", sessionSecret: "x".repeat(32) }
    );
    assert.equal(otpDbDownRes.status, 503);
    const otpTxt = JSON.stringify(await otpDbDownRes.json());
    assert.equal(otpTxt.includes("secret_pw"), false);
  });
});
