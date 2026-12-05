import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { NextRequest } from "next/server";
import {
  handleCitationsCreateRequest,
  handleEligibilityEvaluateRequest,
  handleSchemesListRequest,
  handleSourceChangesCreateRequest,
  handleSourceExpiryGetRequest,
  handleSourcesCreateRequest,
} from "@/lib/api/routeHandlers";
import {
  classifyVersionExpiry,
  markExpiredVersionsStale,
} from "@/services/sources/sourceService";
import { isDatabaseUnavailableError } from "@/lib/api/http";
import {
  remoteKisanSetuClient,
  buildSchemesQueryString,
  ApiClientError,
} from "@/lib/api/kisansetuApi";
import type { PublicDataRepository } from "@/services/schemes/publicSchemeRepository";
import {
  InMemoryPublicDataRepository,
  InMemorySourceManagementRepository,
  TEST_NOW,
} from "./helpers/mockRepositories";

describe("POST /api/v1/eligibility/evaluate", () => {
  const repo = new InMemoryPublicDataRepository();

  it("evaluates all 5 outcomes using rule-runner and wraps with PRELIMINARY TrustEnvelope", async () => {
    // Profile producing LIKELY (pm-kisan, mh-drip) & NOT_ELIGIBLE (closed-relief)
    const req1 = new NextRequest(
      "http://localhost:3000/api/v1/eligibility/evaluate",
      {
        method: "POST",
        headers: {
          "content-type": "application/json",
          "accept-language": "hi",
        },
        body: JSON.stringify({
          profile: {
            stateCode: "MH",
            tenure: "OWNER",
            bankStatus: "YES_AADHAAR_SEEDED",
            incomeBand: "BELOW_1L",
            activities: ["crops"],
          },
        }),
      }
    );
    const res1 = await handleEligibilityEvaluateRequest(req1, repo);
    assert.equal(res1.status, 200);
    assert.equal(res1.headers.get("content-language"), "hi");
    const json1 = await res1.json();

    assert.equal(json1.trust.class, "PRELIMINARY");
    assert.equal(json1.trust.isGovernmentConfirmed, false);
    assert.equal(json1.summary.totalEvaluated, 3);
    assert.equal(json1.summary.counts.LIKELY, 2);
    assert.equal(json1.summary.counts.NOT_ELIGIBLE, 1);

    for (const item of json1.results) {
      assert.equal(item.evaluationTrust.class, "PRELIMINARY");
      assert.equal(item.evaluationTrust.isGovernmentConfirmed, false);
      assert.ok(item.evaluationTrust.schemeVersion);
      assert.ok(item.evaluationTrust.verifiedAt);
      assert.ok(item.evaluationTrust.expiresAt);
      assert.ok(item.evaluationTrust.sources.length > 0);
    }

    // Profile producing MAYBE (passed tenure, skipped optional bankStatus/incomeBand)
    const reqMaybe = new NextRequest(
      "http://localhost:3000/api/v1/eligibility/evaluate",
      {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          schemeSlugs: ["pm-kisan-verified-test"],
          profile: {
            tenure: "OWNER",
            activities: [],
          },
        }),
      }
    );
    const resMaybe = await handleEligibilityEvaluateRequest(reqMaybe, repo);
    const jsonMaybe = await resMaybe.json();
    assert.equal(jsonMaybe.results[0].outcome, "MAYBE");

    // Profile producing ALMOST (passed tenure, failed SOFT bankStatus)
    const reqAlmost = new NextRequest(
      "http://localhost:3000/api/v1/eligibility/evaluate",
      {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          schemeSlugs: ["pm-kisan-verified-test"],
          profile: {
            tenure: "OWNER",
            bankStatus: "YES_NOT_SEEDED",
            incomeBand: "BELOW_1L",
            activities: [],
          },
        }),
      }
    );
    const resAlmost = await handleEligibilityEvaluateRequest(reqAlmost, repo);
    const jsonAlmost = await resAlmost.json();
    assert.equal(jsonAlmost.results[0].outcome, "ALMOST");

    // Profile producing CANNOT_TELL (no fields supplied)
    const reqCannotTell = new NextRequest(
      "http://localhost:3000/api/v1/eligibility/evaluate",
      {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          schemeSlugs: ["pm-kisan-verified-test"],
          profile: {
            activities: [],
          },
        }),
      }
    );
    const resCannotTell = await handleEligibilityEvaluateRequest(
      reqCannotTell,
      repo
    );
    const jsonCannotTell = await resCannotTell.json();
    assert.equal(jsonCannotTell.results[0].outcome, "CANNOT_TELL");
  });

  it("returns 400 for invalid JSON or invalid profile enum values", async () => {
    const badJsonReq = new NextRequest(
      "http://localhost:3000/api/v1/eligibility/evaluate",
      {
        method: "POST",
        body: "{bad json",
      }
    );
    const badJsonRes = await handleEligibilityEvaluateRequest(badJsonReq, repo);
    assert.equal(badJsonRes.status, 400);
    assert.equal((await badJsonRes.json()).error.code, "INVALID_JSON");

    const badEnumReq = new NextRequest(
      "http://localhost:3000/api/v1/eligibility/evaluate",
      {
        method: "POST",
        body: JSON.stringify({
          profile: {
            tenure: "INVALID_TENURE",
            activities: [],
          },
        }),
      }
    );
    const badEnumRes = await handleEligibilityEvaluateRequest(badEnumReq, repo);
    assert.equal(badEnumRes.status, 400);
    assert.equal((await badEnumRes.json()).error.code, "VALIDATION_ERROR");
  });
});

describe("Source Management Architecture & Error Responses", () => {
  const staffAuth = {
    staffActor: { id: "stf-1", role: "STATE_STEWARD" as const },
    nodeEnv: "test",
  };

  it("registers official sources, records citations & changes, and tracks expiry", async () => {
    const srcRepo = new InMemorySourceManagementRepository();

    // Reject non-allowlisted domain
    const badSourceReq = new NextRequest(
      "http://localhost:3000/api/v1/sources",
      {
        method: "POST",
        body: JSON.stringify({
          title: "Unofficial Blog",
          publisher: "Random Site",
          kind: "PORTAL",
          url: "https://unofficial-scheme-blog.example.com/pmkisan",
        }),
      }
    );
    const badSourceRes = await handleSourcesCreateRequest(
      badSourceReq,
      srcRepo,
      staffAuth
    );
    assert.equal(badSourceRes.status, 422);
    assert.equal(
      (await badSourceRes.json()).error.code,
      "NON_OFFICIAL_SOURCE_URL"
    );

    // Accept allowlisted gov.in domain
    const goodSourceReq = new NextRequest(
      "http://localhost:3000/api/v1/sources",
      {
        method: "POST",
        body: JSON.stringify({
          title: "MahaDBT Official Guidelines",
          publisher: "Dept of Agriculture, Maharashtra",
          kind: "GUIDELINE",
          url: "https://mahadbt.maharashtra.gov.in/guidelines.pdf",
          docRef: "MH-GR-2026-10",
          contentHash: "sha256-abc",
        }),
      }
    );
    const goodSourceRes = await handleSourcesCreateRequest(
      goodSourceReq,
      srcRepo,
      staffAuth
    );
    assert.equal(goodSourceRes.status, 201);
    const createdSource = (await goodSourceRes.json()).source;

    // Record citation
    const citReq = new NextRequest(
      "http://localhost:3000/api/v1/sources/citations",
      {
        method: "POST",
        body: JSON.stringify({
          entityType: "SCHEME_VERSION",
          entityId: "33333333-3333-4333-8333-333333333333",
          sourceId: createdSource.id,
          locator: "Page 4, Clause 2",
        }),
      }
    );
    const citRes = await handleCitationsCreateRequest(citReq, srcRepo, staffAuth);
    assert.equal(citRes.status, 201);

    // Missing source returns 404
    const missingCitReq = new NextRequest(
      "http://localhost:3000/api/v1/sources/citations",
      {
        method: "POST",
        body: JSON.stringify({
          entityType: "SCHEME_VERSION",
          entityId: "33333333-3333-4333-8333-333333333333",
          sourceId: "44444444-4444-4444-8444-444444444444",
        }),
      }
    );
    const missingCitRes = await handleCitationsCreateRequest(
      missingCitReq,
      srcRepo,
      staffAuth
    );
    assert.equal(missingCitRes.status, 404);
    assert.equal((await missingCitRes.json()).error.code, "SOURCE_NOT_FOUND");

    // Record source change
    const changeReq = new NextRequest(
      "http://localhost:3000/api/v1/sources/changes",
      {
        method: "POST",
        body: JSON.stringify({
          sourceId: createdSource.id,
          previousHash: "sha256-abc",
          newHash: "sha256-def",
          diffSummary: "Updated subsidy ceiling in Clause 4",
        }),
      }
    );
    const changeRes = await handleSourceChangesCreateRequest(
      changeReq,
      srcRepo,
      staffAuth
    );
    assert.equal(changeRes.status, 201);
    assert.equal((await changeRes.json()).change.triageState, "NEW");

    // Expiry tracking & staleness transition
    srcRepo.versionsList.push(
      {
        versionId: "v-active",
        schemeId: "s-1",
        schemeSlug: "active-scheme",
        versionNo: "v1.0",
        verificationState: "VERIFIED",
        primarySourceId: createdSource.id,
        createdBy: "asha",
        reviewedBy: "vikram",
        verifiedAt: new Date("2026-11-01T00:00:00.000Z"),
        expiresAt: new Date(TEST_NOW.getTime() + 60 * 86_400_000),
      },
      {
        versionId: "v-soon",
        schemeId: "s-2",
        schemeSlug: "expiring-soon-scheme",
        versionNo: "v1.0",
        verificationState: "VERIFIED",
        primarySourceId: createdSource.id,
        createdBy: "asha",
        reviewedBy: "vikram",
        verifiedAt: new Date("2026-10-01T00:00:00.000Z"),
        expiresAt: new Date(TEST_NOW.getTime() + 5 * 86_400_000),
      },
      {
        versionId: "v-expired",
        schemeId: "s-3",
        schemeSlug: "expired-scheme",
        versionNo: "v1.0",
        verificationState: "VERIFIED",
        primarySourceId: createdSource.id,
        createdBy: "asha",
        reviewedBy: "vikram",
        verifiedAt: new Date("2026-08-01T00:00:00.000Z"),
        expiresAt: new Date(TEST_NOW.getTime() - 2 * 86_400_000),
      }
    );

    assert.equal(
      classifyVersionExpiry(
        new Date(TEST_NOW.getTime() - 1000),
        30,
        TEST_NOW
      ).expiryStatus,
      "EXPIRED"
    );

    const expiryReq = new NextRequest(
      "http://localhost:3000/api/v1/sources/expiry?withinDays=30"
    );
    const expiryRes = await handleSourceExpiryGetRequest(
      expiryReq,
      srcRepo,
      staffAuth
    );
    assert.equal(expiryRes.status, 200);
    const expiryJson = await expiryRes.json();
    assert.equal(expiryJson.summary.totalTracked, 3);

    const transitioned = await markExpiredVersionsStale(TEST_NOW, srcRepo);
    assert.equal(transitioned.length, 1);
    assert.equal(transitioned[0]?.versionId, "v-expired");
  });

  it("maps database unavailability errors to 503 DATABASE_UNAVAILABLE", async () => {
    const connErr = new AggregateError(
      [Object.assign(new Error("connect ECONNREFUSED"), { code: "ECONNREFUSED" })],
      "ECONNREFUSED"
    );
    assert.equal(isDatabaseUnavailableError(connErr), true);

    const failingRepo: PublicDataRepository = {
      listVerifiedSchemes: async () => {
        throw connErr;
      },
      getVerifiedSchemeBySlug: async () => {
        throw connErr;
      },
      listStatesWithCoverage: async () => {
        throw connErr;
      },
      getCoverageOverview: async () => {
        throw connErr;
      },
      checkHealth: async () => ({
        configured: true,
        connected: false,
        status: "UNAVAILABLE",
      }),
    };

    const req = new NextRequest("http://localhost:3000/api/v1/schemes");
    const res = await handleSchemesListRequest(req, failingRepo);
    assert.equal(res.status, 503);
    const json = await res.json();
    assert.equal(json.error.code, "DATABASE_UNAVAILABLE");
  });
});

describe("Frontend API Client Preparation", () => {
  it("serializes filters, sends Accept-Language, and parses ApiClientError", async () => {
    const qs = buildSchemesQueryString({
      q: "kisan",
      state: "MH",
      sector: "income-support",
      page: 2,
      limit: 6,
      sort: "benefit",
    });
    assert.equal(
      qs,
      "?q=kisan&state=MH&sector=income-support&sort=benefit&page=2&limit=6"
    );

    let capturedHeader: string | null = null;
    const mockFetch: typeof fetch = async (_input, init) => {
      const headers = new Headers(init?.headers);
      capturedHeader = headers.get("accept-language");
      return new Response(
        JSON.stringify({
          error: { code: "SCHEME_NOT_FOUND", message: "Not found" },
        }),
        { status: 404, headers: { "content-type": "application/json" } }
      );
    };

    await assert.rejects(
      () =>
        remoteKisanSetuClient.getSchemeBySlug("missing", "mr", mockFetch),
      (err: unknown) =>
        err instanceof ApiClientError &&
        err.status === 404 &&
        err.code === "SCHEME_NOT_FOUND"
    );
    assert.equal(capturedHeader, "mr");
  });
});
