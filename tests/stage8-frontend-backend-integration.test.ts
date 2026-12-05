import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { NextRequest } from "next/server";
import { getApiClientMode, kisansetuApi } from "@/lib/api/kisansetuApi";
import { SESSION_COOKIE_NAME } from "@/lib/auth/session";
import {
  handleLogoutRequest,
  handleMeApplicationUpdateRequest,
  handleMeApplicationsCreateRequest,
  handleMeDataGetRequest,
  handleMeEligibilityHistoryRequest,
  handleMeReminderDeleteRequest,
  handleMeReminderToggleRequest,
  handleMeRemindersCreateRequest,
  handleMeSavedSchemeToggleRequest,
  handleOtpRequest,
  handleOtpVerifyRequest,
  type AuthRouteDeps,
} from "@/lib/api/authRouteHandlers";
import {
  handleEligibilityEvaluateRequest,
  handleSchemeDetailRequest,
  handleSchemesListRequest,
  handleSearchSuggestRequest,
  handleStatesRequest,
} from "@/lib/api/routeHandlers";
import {
  handleAdminCoverageGetRequest,
  handleAdminCoveragePatchRequest,
  handleAdminLinkHealthRunRequest,
  handleAdminOverviewRequest,
  handleAdminReportsGetRequest,
  handleAdminReportsPatchRequest,
  handleAdminSchemesListRequest,
  handleAdminSourcesGetRequest,
  handleAdminTranslationsGetRequest,
  handleAdminUsersAuditGetRequest,
  handlePublicErrorReportPostRequest,
} from "@/lib/api/adminRouteHandlers";
import type { AdminManagementRepository } from "@/services/admin/adminService";
import type { AdminErrorReport } from "@/types/domain";
import { InMemoryAuthRepository } from "./helpers/mockAuthRepository";
import {
  InMemoryPublicDataRepository,
  createTestSchemes,
} from "./helpers/mockRepositories";

function extractCookie(setCookie: string | null, name: string): string | null {
  if (!setCookie) return null;
  const m = setCookie.match(new RegExp(`${name}=([^;]+)`));
  return m?.[1] ?? null;
}

class InMemoryAdminRepo implements AdminManagementRepository {
  public reports: AdminErrorReport[] = [];
  public checkedCount = 0;

  async getOverview() {
    return {
      kpis: {
        totalSchemes: 2,
        verified: 1,
        underReview: 1,
        unverified: 0,
        stale: 0,
        openReports: this.reports.filter((r) => r.status === "NEW").length,
      },
      wave1States: [],
      openReports: this.reports.filter((r) => r.status === "NEW"),
      recentAudit: [],
    };
  }

  async listAdminSchemes() {
    return [
      {
        id: "sch-1",
        slug: "pm-kisan",
        officialCode: "PMK",
        level: "CENTRAL",
        stateCode: null,
        status: "OPEN",
        benefitType: "DIRECT_CASH",
        maxBenefitInr: 6000,
        nameEn: "PM Kisan",
        nameHi: "पीएम किसान",
        nameMr: "पीएम किसान",
        shortBenefitEn: "₹6,000 per year",
        departmentNameEn: "DAFW",
        officialPortalUrl: "https://pmkisan.gov.in",
        latestVersionId: "ver-1",
        latestVersionNo: "v1.0",
        verificationState: "UNDER_REVIEW",
        createdBy: "steward-1",
        reviewedBy: null,
        verifiedAt: null,
        expiresAt: null,
        hiReviewed: false,
        mrReviewed: false,
      },
    ];
  }

  async listSourcesWithLinks() {
    return [];
  }

  async runOfficialLinksHealthCheck() {
    this.checkedCount += 1;
    return { checkedCount: 3 };
  }

  async listCoverageStates() {
    return [];
  }

  async markStateReviewedToday(stateCode: string) {
    return { stateCode: stateCode.toUpperCase(), date: "2026-12-05" };
  }

  async listTranslationsMonitor() {
    return { staleOrExpiring: [], translations: [] };
  }

  async setTranslationReviewState(input: {
    versionId: string;
    lang: "hi" | "mr";
    reviewed: boolean;
  }) {
    return {
      versionId: input.versionId,
      lang: input.lang,
      reviewState: input.reviewed ? "APPROVED" : "DRAFT",
    };
  }

  async listUsersAndAudit() {
    return { staffUsers: [], auditLogs: [] };
  }

  async listErrorReports() {
    return this.reports;
  }

  async submitErrorReport(input: {
    schemeId?: string;
    schemeSlug?: string;
    schemeName?: string;
    category: AdminErrorReport["category"];
    description: string;
    suspiciousUrl?: string;
    reportedBy: string;
  }): Promise<AdminErrorReport> {
    const rec: AdminErrorReport = {
      id: "11111111-1111-4111-8111-111111111111",
      ...input,
      reportedAt: "2026-12-05",
      status: "NEW",
    };
    this.reports.push(rec);
    return rec;
  }

  async updateErrorReportStatus(input: {
    reportId: string;
    status: AdminErrorReport["status"];
    resolutionNotes: string;
  }) {
    const rep = this.reports.find((r) => r.id === input.reportId);
    if (!rep) return null;
    rep.status = input.status;
    rep.resolutionNotes = input.resolutionNotes;
    return rep;
  }
}

describe("Stage 8 — Complete Frontend–Backend Integration Journeys", () => {
  it("defaults API client to remote mode and avoids showing fake schemes when database has 0 verified schemes", async () => {
    assert.equal(getApiClientMode(), "remote");

    const emptyRepo = new InMemoryPublicDataRepository({ schemes: [] });
    const res = await handleSchemesListRequest(
      new NextRequest("http://localhost:3000/api/v1/schemes"),
      emptyRepo
    );
    assert.equal(res.status, 200);
    const body = (await res.json()) as { items: unknown[]; totalMatched: number };
    assert.equal(body.items.length, 0);
    assert.equal(body.totalMatched, 0);

    // Ensure kisansetuApi throws rather than returning mock store data on remote HTTP error
    const origFetch = globalThis.fetch;
    globalThis.fetch = async () =>
      new Response(
        JSON.stringify({
          error: { code: "DATABASE_UNAVAILABLE", message: "PostgreSQL not connected" },
        }),
        { status: 503 }
      );
    try {
      await assert.rejects(
        () => kisansetuApi.listSchemes(),
        (err: unknown) =>
          Boolean(
            err &&
              typeof err === "object" &&
              "code" in err &&
              err.code === "DATABASE_UNAVAILABLE"
          )
      );
    } finally {
      globalThis.fetch = origFetch;
    }
  });

  it("Journeys 1, 2 & 10: Guest discovers verified schemes, checks eligibility without login, and never sees unverified drafts", async () => {
    const repo = new InMemoryPublicDataRepository({
      schemes: createTestSchemes(),
    });

    // Journey 1: Discover verified schemes & states
    const listRes = await handleSchemesListRequest(
      new NextRequest("http://localhost:3000/api/v1/schemes?page=1&limit=6"),
      repo
    );
    assert.equal(listRes.status, 200);
    const listBody = (await listRes.json()) as {
      items: { slug: string; trust: { verificationState: string } }[];
    };
    assert.ok(listBody.items.length > 0);
    assert.equal(
      listBody.items.every((i) => i.trust.verificationState === "VERIFIED"),
      true
    );

    const statesRes = await handleStatesRequest(
      new NextRequest("http://localhost:3000/api/v1/states"),
      repo
    );
    assert.equal(statesRes.status, 200);

    // Journey 10: Unverified and expired scheme slugs return 404 on public detail & excluded from search suggestions
    const unverifiedDetail = await handleSchemeDetailRequest(
      new NextRequest("http://localhost:3000/api/v1/schemes/up-solar-unverified-test"),
      "up-solar-unverified-test",
      repo
    );
    assert.equal(unverifiedDetail.status, 404);

    const suggestRes = await handleSearchSuggestRequest(
      new NextRequest("http://localhost:3000/api/v1/search/suggest?q=unverified"),
      repo
    );
    assert.equal(suggestRes.status, 200);
    const suggestBody = (await suggestRes.json()) as { suggestions: unknown[] };
    assert.equal(suggestBody.suggestions.length, 0);

    // Journey 2: Guest runs eligibility evaluation without login and gets PRELIMINARY results
    const eligRes = await handleEligibilityEvaluateRequest(
      new NextRequest("http://localhost:3000/api/v1/eligibility/evaluate", {
        method: "POST",
        body: JSON.stringify({
          profile: {
            stateCode: "MH",
            farmerType: "SMALL",
            tenure: "OWNER",
            landRange: "UP_TO_2_ACRES",
          },
        }),
      }),
      repo
    );
    assert.equal(eligRes.status, 200);
    const eligBody = (await eligRes.json()) as {
      trust: { class: string; isGovernmentConfirmed: boolean };
      results: unknown[];
    };
    assert.equal(eligBody.trust.class, "PRELIMINARY");
    assert.equal(eligBody.trust.isGovernmentConfirmed, false);
    assert.ok(eligBody.results.length > 0);
  });

  it("Journeys 3–7: OTP sign-in, saving schemes across re-login, eligibility history, reminders, applications & user isolation", async () => {
    const authRepo = new InMemoryAuthRepository();
    const deps: AuthRouteDeps = { repo: authRepo, nodeEnv: "development" };

    // Journey 3: Sign in via Mobile +91 OTP
    const otpReqRes = await handleOtpRequest(
      new NextRequest("http://localhost:3000/api/v1/auth/otp/request", {
        method: "POST",
        body: JSON.stringify({
          channel: "SMS",
          phone: "9876543210",
          countryCode: "+91",
        }),
      }),
      deps
    );
    assert.equal(otpReqRes.status, 200);
    const otpCode = (await otpReqRes.json()).devMockOtp as string;

    const otpVerifyRes = await handleOtpVerifyRequest(
      new NextRequest("http://localhost:3000/api/v1/auth/otp/verify", {
        method: "POST",
        body: JSON.stringify({
          channel: "SMS",
          phone: "9876543210",
          countryCode: "+91",
          otp: otpCode,
        }),
      }),
      deps
    );
    assert.equal(otpVerifyRes.status, 200);
    const sessionToken1 = extractCookie(
      otpVerifyRes.headers.get("set-cookie"),
      SESSION_COOKIE_NAME
    )!;
    assert.ok(sessionToken1);

    // Journey 4: Save a scheme
    const saveRes = await handleMeSavedSchemeToggleRequest(
      new NextRequest("http://localhost:3000/api/v1/me/saved-schemes", {
        method: "POST",
        headers: { cookie: `${SESSION_COOKIE_NAME}=${sessionToken1}` },
        body: JSON.stringify({ schemeId: "sch-verified-central-1", schemeSlug: "pm-kisan" }),
      }),
      deps
    );
    assert.equal(saveRes.status, 200);
    assert.deepEqual((await saveRes.json()).savedSchemeIds, ["sch-verified-central-1"]);

    // Journey 6: Save & view eligibility history
    const histRes = await handleMeEligibilityHistoryRequest(
      new NextRequest("http://localhost:3000/api/v1/me/eligibility-history", {
        method: "POST",
        headers: { cookie: `${SESSION_COOKIE_NAME}=${sessionToken1}` },
        body: JSON.stringify({
          profileSnapshot: { stateCode: "MH", activities: ["FOOD_GRAINS"] },
          rulesetVersion: "v1.0",
          summaryCounts: { LIKELY: 2, MAYBE: 1 },
          matchedSchemeSlugs: ["pm-kisan-verified-test"],
        }),
      }),
      deps
    );
    assert.equal(histRes.status, 201);

    // Journey 7: Applications & Reminders
    const appCreateRes = await handleMeApplicationsCreateRequest(
      new NextRequest("http://localhost:3000/api/v1/me/applications", {
        method: "POST",
        headers: { cookie: `${SESSION_COOKIE_NAME}=${sessionToken1}` },
        body: JSON.stringify({
          schemeId: "sch-verified-central-1",
          schemeSlug: "pm-kisan",
          schemeName: { en: "PM Kisan", hi: "पीएम किसान", mr: "पीएम किसान" },
          stage: "APPLIED",
          appliedOn: "2026-12-05",
          nextAction: "Check DBT status",
        }),
      }),
      deps
    );
    assert.equal(appCreateRes.status, 201);
    const appId = (await appCreateRes.json()).application.id as string;

    const appUpdateRes = await handleMeApplicationUpdateRequest(
      new NextRequest(`http://localhost:3000/api/v1/me/applications/${appId}`, {
        method: "PATCH",
        headers: { cookie: `${SESSION_COOKIE_NAME}=${sessionToken1}` },
        body: JSON.stringify({ stage: "APPROVED", note: "Installment credited" }),
      }),
      appId,
      deps
    );
    assert.equal(appUpdateRes.status, 200);

    const remCreateRes = await handleMeRemindersCreateRequest(
      new NextRequest("http://localhost:3000/api/v1/me/reminders", {
        method: "POST",
        headers: { cookie: `${SESSION_COOKIE_NAME}=${sessionToken1}` },
        body: JSON.stringify({
          title: "Renew 7/12 extract",
          dueDate: "2026-12-15",
          type: "DOCUMENT",
          channel: "IN_APP",
        }),
      }),
      deps
    );
    assert.equal(remCreateRes.status, 201);
    const remId = (await remCreateRes.json()).reminder.id as string;

    const remToggle = await handleMeReminderToggleRequest(
      new NextRequest(`http://localhost:3000/api/v1/me/reminders/${remId}`, {
        method: "PATCH",
        headers: { cookie: `${SESSION_COOKIE_NAME}=${sessionToken1}` },
      }),
      remId,
      deps
    );
    assert.equal(remToggle.status, 200);
    assert.equal((await remToggle.json()).reminder.completed, true);

    const remDel = await handleMeReminderDeleteRequest(
      new NextRequest(`http://localhost:3000/api/v1/me/reminders/${remId}`, {
        method: "DELETE",
        headers: { cookie: `${SESSION_COOKIE_NAME}=${sessionToken1}` },
      }),
      remId,
      deps
    );
    assert.equal(remDel.status, 200);

    // Journey 5: Logout & sign back in -> saved schemes, eligibility history & applications persist
    await handleLogoutRequest(
      new NextRequest("http://localhost:3000/api/v1/auth/logout", {
        method: "POST",
        headers: { cookie: `${SESSION_COOKIE_NAME}=${sessionToken1}` },
      }),
      deps
    );

    const postLogoutMe = await handleMeDataGetRequest(
      new NextRequest("http://localhost:3000/api/v1/me/data", {
        headers: { cookie: `${SESSION_COOKIE_NAME}=${sessionToken1}` },
      }),
      deps
    );
    assert.equal(postLogoutMe.status, 401);

    // Re-login via Email/SMS OTP for same number
    const req2 = await handleOtpRequest(
      new NextRequest("http://localhost:3000/api/v1/auth/otp/request", {
        method: "POST",
        body: JSON.stringify({ channel: "SMS", phone: "9876543210", countryCode: "+91" }),
      }),
      deps
    );
    const otp2 = (await req2.json()).devMockOtp as string;
    const ver2 = await handleOtpVerifyRequest(
      new NextRequest("http://localhost:3000/api/v1/auth/otp/verify", {
        method: "POST",
        body: JSON.stringify({
          channel: "SMS",
          phone: "9876543210",
          countryCode: "+91",
          otp: otp2,
        }),
      }),
      deps
    );
    const sessionToken2 = extractCookie(
      ver2.headers.get("set-cookie"),
      SESSION_COOKIE_NAME
    )!;
    const restoredMe = await handleMeDataGetRequest(
      new NextRequest("http://localhost:3000/api/v1/me/data", {
        headers: { cookie: `${SESSION_COOKIE_NAME}=${sessionToken2}` },
      }),
      deps
    );
    assert.equal(restoredMe.status, 200);
    const restoredBody = await restoredMe.json();
    assert.deepEqual(restoredBody.data.savedSchemeIds, ["sch-verified-central-1"]);
    assert.equal(restoredBody.data.eligibilityHistory.length, 1);
    assert.equal(restoredBody.data.applications[0].stage, "APPROVED");

    // Distinct second user must NOT see first user's saved data
    const otherReq = await handleOtpRequest(
      new NextRequest("http://localhost:3000/api/v1/auth/otp/request", {
        method: "POST",
        body: JSON.stringify({ channel: "SMS", phone: "9999988888", countryCode: "+91" }),
      }),
      deps
    );
    const otherOtp = (await otherReq.json()).devMockOtp as string;
    const otherVer = await handleOtpVerifyRequest(
      new NextRequest("http://localhost:3000/api/v1/auth/otp/verify", {
        method: "POST",
        body: JSON.stringify({
          channel: "SMS",
          phone: "9999988888",
          countryCode: "+91",
          otp: otherOtp,
        }),
      }),
      deps
    );
    const otherToken = extractCookie(
      otherVer.headers.get("set-cookie"),
      SESSION_COOKIE_NAME
    )!;
    const otherMe = await handleMeDataGetRequest(
      new NextRequest("http://localhost:3000/api/v1/me/data", {
        headers: { cookie: `${SESSION_COOKIE_NAME}=${otherToken}` },
      }),
      deps
    );
    const otherBody = await otherMe.json();
    assert.equal(otherBody.data.savedSchemeIds.length, 0);
    assert.equal(otherBody.data.eligibilityHistory.length, 0);
    assert.equal(otherBody.data.applications.length, 0);
  });

  it("Journeys 8 & 9: Authorized staff access admin features while unauthenticated and FARMER users are blocked cleanly", async () => {
    const authRepo = new InMemoryAuthRepository();
    const adminRepo = new InMemoryAdminRepo();
    const deps: AuthRouteDeps = { repo: authRepo, nodeEnv: "development" };

    // Create FARMER session + promote second user to REVIEWER session
    const farmerReq = await handleOtpRequest(
      new NextRequest("http://localhost:3000/api/v1/auth/otp/request", {
        method: "POST",
        body: JSON.stringify({ channel: "EMAIL", email: "farmer@example.com" }),
      }),
      deps
    );
    const farmerOtp = (await farmerReq.json()).devMockOtp as string;
    const farmerVer = await handleOtpVerifyRequest(
      new NextRequest("http://localhost:3000/api/v1/auth/otp/verify", {
        method: "POST",
        body: JSON.stringify({
          channel: "EMAIL",
          email: "farmer@example.com",
          otp: farmerOtp,
        }),
      }),
      deps
    );
    const farmerCookie = extractCookie(
      farmerVer.headers.get("set-cookie"),
      SESSION_COOKIE_NAME
    )!;

    // Staff user created and given REVIEWER role in repository
    const staffReq = await handleOtpRequest(
      new NextRequest("http://localhost:3000/api/v1/auth/otp/request", {
        method: "POST",
        body: JSON.stringify({ channel: "EMAIL", email: "reviewer@kisansetu.gov.in" }),
      }),
      deps
    );
    const staffOtp = (await staffReq.json()).devMockOtp as string;
    const staffVer = await handleOtpVerifyRequest(
      new NextRequest("http://localhost:3000/api/v1/auth/otp/verify", {
        method: "POST",
        body: JSON.stringify({
          channel: "EMAIL",
          email: "reviewer@kisansetu.gov.in",
          otp: staffOtp,
        }),
      }),
      deps
    );
    const staffJson = (await staffVer.json()) as { user: { id: string } };
    const storedStaff = authRepo.users.get(staffJson.user.id)!;
    storedStaff.role = "REVIEWER";
    const staffCookie = extractCookie(
      staffVer.headers.get("set-cookie"),
      SESSION_COOKIE_NAME
    )!;

    // Journey 9a: Unauthenticated caller gets 401
    const unauthAdmin = await handleAdminOverviewRequest(
      new NextRequest("http://localhost:3000/api/v1/admin/overview"),
      adminRepo,
      { authDeps: deps }
    );
    assert.equal(unauthAdmin.status, 401);

    // Journey 9b: Authenticated FARMER gets 403 FORBIDDEN across admin routes
    const farmerAdmin = await handleAdminSchemesListRequest(
      new NextRequest("http://localhost:3000/api/v1/admin/schemes", {
        headers: { cookie: `${SESSION_COOKIE_NAME}=${farmerCookie}` },
      }),
      adminRepo,
      { authDeps: deps }
    );
    assert.equal(farmerAdmin.status, 403);

    // Public error report submission works without login, and staff triages it cleanly
    const pubReportRes = await handlePublicErrorReportPostRequest(
      new NextRequest("http://localhost:3000/api/v1/reports", {
        method: "POST",
        body: JSON.stringify({
          category: "SUSPICIOUS_SITE",
          description: "Reported fake domain claiming PM-KISAN registration fee.",
          suspiciousUrl: "https://fake-pmkisan-fee.com",
          reportedBy: "Farmer in Satara",
        }),
      }),
      adminRepo
    );
    assert.equal(pubReportRes.status, 201);

    // Journey 8: Authorized staff REVIEWER accesses all admin features cleanly
    const authHeaders = { cookie: `${SESSION_COOKIE_NAME}=${staffCookie}` };
    const overRes = await handleAdminOverviewRequest(
      new NextRequest("http://localhost:3000/api/v1/admin/overview", { headers: authHeaders }),
      adminRepo,
      { authDeps: deps }
    );
    assert.equal(overRes.status, 200);
    assert.equal((await overRes.json()).kpis.openReports, 1);

    assert.equal(
      (
        await handleAdminSourcesGetRequest(
          new NextRequest("http://localhost:3000/api/v1/admin/sources", { headers: authHeaders }),
          adminRepo,
          { authDeps: deps }
        )
      ).status,
      200
    );
    assert.equal(
      (
        await handleAdminLinkHealthRunRequest(
          new NextRequest("http://localhost:3000/api/v1/admin/sources", {
            method: "POST",
            headers: authHeaders,
          }),
          adminRepo,
          { authDeps: deps }
        )
      ).status,
      200
    );
    assert.equal(
      (
        await handleAdminCoverageGetRequest(
          new NextRequest("http://localhost:3000/api/v1/admin/coverage", { headers: authHeaders }),
          adminRepo,
          { authDeps: deps }
        )
      ).status,
      200
    );
    assert.equal(
      (
        await handleAdminCoveragePatchRequest(
          new NextRequest("http://localhost:3000/api/v1/admin/coverage", {
            method: "PATCH",
            headers: authHeaders,
            body: JSON.stringify({ stateCode: "MH" }),
          }),
          adminRepo,
          { authDeps: deps }
        )
      ).status,
      200
    );
    assert.equal(
      (
        await handleAdminTranslationsGetRequest(
          new NextRequest("http://localhost:3000/api/v1/admin/translations", {
            headers: authHeaders,
          }),
          adminRepo,
          { authDeps: deps }
        )
      ).status,
      200
    );
    assert.equal(
      (
        await handleAdminUsersAuditGetRequest(
          new NextRequest("http://localhost:3000/api/v1/admin/users-audit", {
            headers: authHeaders,
          }),
          adminRepo,
          { authDeps: deps }
        )
      ).status,
      200
    );

    const repList = await handleAdminReportsGetRequest(
      new NextRequest("http://localhost:3000/api/v1/admin/reports", { headers: authHeaders }),
      adminRepo,
      { authDeps: deps }
    );
    assert.equal(repList.status, 200);
    const firstReportId = ((await repList.json()).reports as AdminErrorReport[])[0]!.id;

    const triageRes = await handleAdminReportsPatchRequest(
      new NextRequest("http://localhost:3000/api/v1/admin/reports", {
        method: "PATCH",
        headers: authHeaders,
        body: JSON.stringify({
          reportId: firstReportId,
          status: "RESOLVED",
          resolutionNotes: "Blocked domain warning added.",
        }),
      }),
      adminRepo,
      { authDeps: deps }
    );
    assert.equal(triageRes.status, 200);
    assert.equal((await triageRes.json()).report.status, "RESOLVED");
  });
});
