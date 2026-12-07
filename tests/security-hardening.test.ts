import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { NextRequest } from "next/server";
import {
  handleCitationsCreateRequest,
  handleCitationsListRequest,
  handleCoverageRequest,
  handleEligibilityEvaluateRequest,
  handleHealthRequest,
  handleSchemeDetailRequest,
  handleSchemesListRequest,
  handleSearchSuggestRequest,
  handleSourceChangesCreateRequest,
  handleSourceChangesListRequest,
  handleSourceChangesTriageRequest,
  handleSourceExpiryGetRequest,
  handleSourcesCreateRequest,
  handleSourcesListRequest,
  handleStatesRequest,
} from "@/lib/api/routeHandlers";
import { handleApiError } from "@/lib/api/http";
import { formatSafeDbErrorLog } from "@/db/errorLog";
import type { PublicDataRepository } from "@/services/schemes/publicSchemeRepository";
import {
  InMemoryPublicDataRepository,
  InMemorySourceManagementRepository,
} from "./helpers/mockRepositories";

describe("Security Hardening: /api/v1/sources/* Authorization & Production Lockdown", () => {
  const srcRepo = new InMemorySourceManagementRepository();

  it("rejects unauthenticated callers on all /api/v1/sources/* endpoints with 401", async () => {
    const reqList = new NextRequest("http://localhost:3000/api/v1/sources");
    const resList = await handleSourcesListRequest(reqList, srcRepo, {
      nodeEnv: "test",
    });
    assert.equal(resList.status, 401);
    assert.equal((await resList.json()).error.code, "UNAUTHENTICATED");

    const reqPostSource = new NextRequest(
      "http://localhost:3000/api/v1/sources",
      {
        method: "POST",
        body: JSON.stringify({
          title: "Test",
          publisher: "GoI",
          kind: "GUIDELINE",
          url: "https://agricoop.gov.in",
        }),
      }
    );
    const resPostSource = await handleSourcesCreateRequest(
      reqPostSource,
      srcRepo,
      { nodeEnv: "test" }
    );
    assert.equal(resPostSource.status, 401);

    const reqCitList = new NextRequest(
      "http://localhost:3000/api/v1/sources/citations?entityType=SCHEME_VERSION&entityId=11111111-1111-4111-8111-111111111111"
    );
    assert.equal(
      (await handleCitationsListRequest(reqCitList, srcRepo, { nodeEnv: "test" }))
        .status,
      401
    );

    const reqCitPost = new NextRequest(
      "http://localhost:3000/api/v1/sources/citations",
      {
        method: "POST",
        body: JSON.stringify({
          entityType: "SCHEME_VERSION",
          entityId: "11111111-1111-4111-8111-111111111111",
          sourceId: "22222222-2222-4222-8222-222222222222",
        }),
      }
    );
    assert.equal(
      (await handleCitationsCreateRequest(reqCitPost, srcRepo, { nodeEnv: "test" }))
        .status,
      401
    );

    const reqChangesGet = new NextRequest(
      "http://localhost:3000/api/v1/sources/changes"
    );
    assert.equal(
      (
        await handleSourceChangesListRequest(reqChangesGet, srcRepo, {
          nodeEnv: "test",
        })
      ).status,
      401
    );

    const reqChangesPost = new NextRequest(
      "http://localhost:3000/api/v1/sources/changes",
      {
        method: "POST",
        body: JSON.stringify({
          sourceId: "22222222-2222-4222-8222-222222222222",
          diffSummary: "Updated text",
        }),
      }
    );
    assert.equal(
      (
        await handleSourceChangesCreateRequest(reqChangesPost, srcRepo, {
          nodeEnv: "test",
        })
      ).status,
      401
    );

    const reqChangesPatch = new NextRequest(
      "http://localhost:3000/api/v1/sources/changes",
      {
        method: "PATCH",
        body: JSON.stringify({
          changeId: "22222222-2222-4222-8222-222222222222",
          triageState: "ASSESSED",
        }),
      }
    );
    assert.equal(
      (
        await handleSourceChangesTriageRequest(reqChangesPatch, srcRepo, {
          nodeEnv: "test",
        })
      ).status,
      401
    );

    const reqExpiry = new NextRequest(
      "http://localhost:3000/api/v1/sources/expiry"
    );
    assert.equal(
      (await handleSourceExpiryGetRequest(reqExpiry, srcRepo, { nodeEnv: "test" }))
        .status,
      401
    );
  });

  it("rejects unauthorized roles (non-source-management roles) with 403 FORBIDDEN", async () => {
    const unauthorizedRoles = ["LOCALIZATION_EDITOR", "RULE_ENGINEER", "FARMER"];

    for (const role of unauthorizedRoles) {
      const req = new NextRequest("http://localhost:3000/api/v1/sources", {
        method: "POST",
        body: JSON.stringify({
          title: "Test",
          publisher: "GoI",
          kind: "GUIDELINE",
          url: "https://agricoop.gov.in",
        }),
      });
      const res = await handleSourcesCreateRequest(req, srcRepo, {
        staffActor: { id: "usr-1", role },
        nodeEnv: "test",
      });
      assert.equal(res.status, 403);
      assert.equal((await res.json()).error.code, "FORBIDDEN");

      const triageReq = new NextRequest(
        "http://localhost:3000/api/v1/sources/changes",
        {
          method: "PATCH",
          body: JSON.stringify({
            changeId: "22222222-2222-4222-8222-222222222222",
            triageState: "ACTIONED",
          }),
        }
      );
      const triageRes = await handleSourceChangesTriageRequest(
        triageReq,
        srcRepo,
        {
          staffActor: { id: "usr-1", role },
          nodeEnv: "test",
        }
      );
      assert.equal(triageRes.status, 403);
      assert.equal((await triageRes.json()).error.code, "FORBIDDEN");
    }
  });

  it("allows authorized staff roles in non-production and allows triage modification with actor id", async () => {
    const localRepo = new InMemorySourceManagementRepository();
    const stewardAuth = {
      staffActor: { id: "stf-asha", role: "STATE_STEWARD" as const },
      nodeEnv: "development",
    };

    const createRes = await handleSourcesCreateRequest(
      new NextRequest("http://localhost:3000/api/v1/sources", {
        method: "POST",
        body: JSON.stringify({
          title: "PM-KISAN Guidelines",
          publisher: "MoA GoI",
          kind: "GUIDELINE",
          url: "https://pmkisan.gov.in/guidelines.pdf",
        }),
      }),
      localRepo,
      stewardAuth
    );
    assert.equal(createRes.status, 201);
    const sourceId = (await createRes.json()).source.id as string;

    const changeRes = await handleSourceChangesCreateRequest(
      new NextRequest("http://localhost:3000/api/v1/sources/changes", {
        method: "POST",
        body: JSON.stringify({
          sourceId,
          diffSummary: "Updated section 2",
        }),
      }),
      localRepo,
      stewardAuth
    );
    assert.equal(changeRes.status, 201);
    const changeId = (await changeRes.json()).change.id as string;

    const triageRes = await handleSourceChangesTriageRequest(
      new NextRequest("http://localhost:3000/api/v1/sources/changes", {
        method: "PATCH",
        body: JSON.stringify({
          changeId,
          triageState: "ASSESSED",
        }),
      }),
      localRepo,
      {
        staffActor: { id: "stf-vikram", role: "REVIEWER" },
        nodeEnv: "test",
      }
    );
    assert.equal(triageRes.status, 200);
    const triageJson = await triageRes.json();
    assert.equal(triageJson.change.triageState, "ASSESSED");
    assert.equal(triageJson.change.assessedBy, "stf-vikram");
  });

  it("disables all /api/v1/sources/* endpoints in production even if a staff context is present", async () => {
    const prodOptions = {
      staffActor: { id: "stf-lead", role: "NATIONAL_LEAD" as const },
      nodeEnv: "production",
    };

    const writeHandlers = [
      handleSourcesCreateRequest(
        new NextRequest("http://localhost:3000/api/v1/sources", {
          method: "POST",
          body: "{}",
        }),
        srcRepo,
        prodOptions
      ),
      handleCitationsCreateRequest(
        new NextRequest("http://localhost:3000/api/v1/sources/citations", {
          method: "POST",
          body: "{}",
        }),
        srcRepo,
        prodOptions
      ),
      handleSourceChangesCreateRequest(
        new NextRequest("http://localhost:3000/api/v1/sources/changes", {
          method: "POST",
          body: "{}",
        }),
        srcRepo,
        prodOptions
      ),
      handleSourceChangesTriageRequest(
        new NextRequest("http://localhost:3000/api/v1/sources/changes", {
          method: "PATCH",
          body: "{}",
        }),
        srcRepo,
        prodOptions
      ),
      handleSourceExpiryGetRequest(
        new NextRequest("http://localhost:3000/api/v1/sources/expiry"),
        srcRepo,
        prodOptions
      ),
    ];

    for (const promise of writeHandlers) {
      const res = await promise;
      assert.equal(res.status, 403);
      const body = await res.json();
      assert.equal(body.error.code, "SOURCE_MANAGEMENT_DISABLED");
    }
  });
});

describe("Security Hardening: Public Endpoints Access & Error Sanitization", () => {
  it("keeps all public scheme discovery, search, states, coverage, eligibility, and health endpoints accessible", async () => {
    const repo = new InMemoryPublicDataRepository();

    assert.equal(
      (
        await handleSchemesListRequest(
          new NextRequest("http://localhost:3000/api/v1/schemes"),
          repo
        )
      ).status,
      200
    );
    assert.equal(
      (
        await handleSchemeDetailRequest(
          new NextRequest(
            "http://localhost:3000/api/v1/schemes/pm-kisan-verified-test"
          ),
          "pm-kisan-verified-test",
          repo
        )
      ).status,
      200
    );
    assert.equal(
      (
        await handleSearchSuggestRequest(
          new NextRequest("http://localhost:3000/api/v1/search/suggest?q=kisan"),
          repo
        )
      ).status,
      200
    );
    assert.equal(
      (
        await handleStatesRequest(
          new NextRequest("http://localhost:3000/api/v1/states"),
          repo
        )
      ).status,
      200
    );
    assert.equal(
      (
        await handleCoverageRequest(
          new NextRequest("http://localhost:3000/api/v1/coverage"),
          repo
        )
      ).status,
      200
    );
    assert.equal(
      (
        await handleEligibilityEvaluateRequest(
          new NextRequest(
            "http://localhost:3000/api/v1/eligibility/evaluate",
            {
              method: "POST",
              body: JSON.stringify({
                profile: { stateCode: "MH", activities: ["crops"] },
              }),
            }
          ),
          repo
        )
      ).status,
      200
    );
    assert.equal(
      (
        await handleHealthRequest(
          new NextRequest("http://localhost:3000/api/v1/health"),
          repo
        )
      ).status,
      200
    );
  });

  it("sanitizes internal database errors and never leaks credentials, hosts, or SQL", async () => {
    const sensitiveErrors = [
      Object.assign(
        new Error(
          'password authentication failed for user "kisansetu_prod" at postgresql://kisansetu_prod:s3cr3t@10.20.30.40:5432/kisansetu'
        ),
        { code: "28P01" }
      ),
      Object.assign(
        new Error('relation "scheme_versions" does not exist in SELECT * FROM scheme_versions'),
        { code: "42P01" }
      ),
      new Error(
        "Unexpected failure reading postgresql://admin:topsecret@db.internal:5432/prod"
      ),
    ];

    for (const sensitiveErr of sensitiveErrors) {
      const res = handleApiError(sensitiveErr, "en");
      assert.ok(res.status === 503 || res.status === 500);
      assert.equal(res.headers.get("x-content-type-options"), "nosniff");
      assert.equal(res.headers.get("cache-control"), "no-store");

      const serialized = JSON.stringify(await res.json());
      assert.equal(serialized.includes("s3cr3t"), false);
      assert.equal(serialized.includes("topsecret"), false);
      assert.equal(serialized.includes("postgresql://"), false);
      assert.equal(serialized.includes("10.20.30.40"), false);
      assert.equal(serialized.includes("scheme_versions"), false);
      assert.equal(serialized.includes("kisansetu_prod"), false);
    }

    // Also verify failing public repository never leaks internal DB error strings
    const leakyRepo: PublicDataRepository = {
      listVerifiedSchemes: async () => {
        throw Object.assign(
          new Error("connect ECONNREFUSED 10.20.30.40:5432 user=secret"),
          { code: "ECONNREFUSED" }
        );
      },
      getVerifiedSchemeBySlug: async () => null,
      listStatesWithCoverage: async () => [],
      getCoverageOverview: async () => ({
        national: {
          centralVerified: 0,
          centralStale: 0,
          centralUnderReview: 0,
          centralUnverified: 0,
          centralExpired: 0,
        },
        states: [],
      }),
      checkHealth: async () => ({
        configured: true,
        connected: false,
        status: "UNAVAILABLE",
        message: "Database service is currently unreachable.",
      }),
    };

    const res = await handleSchemesListRequest(
      new NextRequest("http://localhost:3000/api/v1/schemes"),
      leakyRepo
    );
    assert.equal(res.status, 503);
    const bodyText = JSON.stringify(await res.json());
    assert.equal(bodyText.includes("10.20.30.40"), false);
    assert.equal(bodyText.includes("secret"), false);
  });

  it("formats safe DB diagnostic logs preserving error codes while redacting DSNs, passwords, IPs, and PII", () => {
    const rawErr = Object.assign(
      new Error(
        "connect failed for postgresql://postgres.abc:SuperSecret99@10.20.30.40:6543/postgres password=my_pw user@example.com"
      ),
      {
        code: "SELF_SIGNED_CERT_IN_CHAIN",
        cause: Object.assign(new Error("TLS handshake failed"), {
          code: "DEPTH_ZERO_SELF_SIGNED_CERT",
        }),
      }
    );

    const safe = formatSafeDbErrorLog(rawErr);
    assert.equal(safe.code, "SELF_SIGNED_CERT_IN_CHAIN");
    assert.equal(safe.causeCode, "DEPTH_ZERO_SELF_SIGNED_CERT");
    assert.equal(safe.message.includes("SuperSecret99"), false);
    assert.equal(safe.message.includes("my_pw"), false);
    assert.equal(safe.message.includes("10.20.30.40"), false);
    assert.equal(safe.message.includes("user@example.com"), false);
    assert.equal(safe.message.includes("postgresql://"), false);
    assert.ok(safe.message.includes("[REDACTED_DSN]"));

    const aggErr = Object.assign(new AggregateError([
      Object.assign(new Error("connect ENETUNREACH 2406:da1a:1234:5678::1:5432"), {
        code: "ENETUNREACH",
      }),
    ], ""), {});
    const safeAgg = formatSafeDbErrorLog(aggErr);
    assert.equal(safeAgg.code, "ENETUNREACH");
    assert.equal(safeAgg.message.includes("2406:da1a"), false);
    assert.ok(safeAgg.message.includes("[REDACTED_IP]"));
  });
});
