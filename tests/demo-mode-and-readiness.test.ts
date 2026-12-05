import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { NextRequest } from "next/server";
import {
  DEMO_SCHEMES,
  DEMO_STATES,
  SAMPLE_DATA_LABEL,
  evaluateDemoEligibility,
  getDemoCoverage,
  getDemoSchemeBySlug,
  getDemoStateByCode,
  queryDemoSchemes,
  suggestDemoSchemes,
} from "@/lib/demo-data/demoDataset";
import { evaluateAllEligibleSchemes } from "@/features/eligibility/rule-runner";
import {
  evaluatePublicEligibility,
  getPublicSchemeBySlug,
  queryPublicSchemes,
  suggestPublicSchemes,
} from "@/services/schemes/publicSchemeService";
import {
  handleAuthSessionRequest,
  handleGoogleStartRequest,
  handleOtpRequest,
} from "@/lib/api/authRouteHandlers";
import { handleHealthRequest } from "@/lib/api/routeHandlers";
import { InMemoryAuthRepository } from "./helpers/mockAuthRepository";
import { InMemoryPublicDataRepository } from "./helpers/mockRepositories";

describe("Early Vercel Deployment Readiness & Isolated Demonstration Mode", () => {
  it("marks every sample scheme as isDemoFixture + isDemoSample without verified dates or invented coverage stats", () => {
    assert.ok(DEMO_SCHEMES.length >= 5);
    for (const scheme of DEMO_SCHEMES) {
      assert.equal(scheme.isDemoFixture, true);
      assert.equal(scheme.isDemoSample, true);
      assert.equal(scheme.trust.verifiedAt, undefined);
      assert.equal(scheme.reviewedBy, undefined);
      assert.ok(scheme.trust.disclaimer?.includes(SAMPLE_DATA_LABEL));
    }
    assert.equal(DEMO_STATES.length, 36);
    for (const st of DEMO_STATES) {
      assert.equal(st.verifiedCount, 0);
      assert.equal(st.inventoryCount, 0);
      assert.equal(st.lastFullReviewDate, null);
    }
  });

  it("never mixes demo schemes into real publicSchemeService or evaluateAllEligibleSchemes", async () => {
    const repoWithDemo = new InMemoryPublicDataRepository({
      schemes: DEMO_SCHEMES,
    });

    const listRes = await queryPublicSchemes(
      { page: 1, sort: "relevance", deadlineOnly: false },
      "en",
      repoWithDemo
    );
    assert.equal(listRes.items.length, 0);

    const detailRes = await getPublicSchemeBySlug(
      DEMO_SCHEMES[0]!.slug,
      "en",
      repoWithDemo
    );
    assert.equal(detailRes, null);

    const suggestRes = await suggestPublicSchemes(
      { q: "kisan", limit: 5 },
      "en",
      repoWithDemo
    );
    assert.equal(suggestRes.suggestions.length, 0);

    const eligRes = await evaluatePublicEligibility(
      {
        profile: {
          stateCode: "MH",
          farmerType: "SMALL",
          tenure: "OWNER",
          activities: [],
        },
      },
      "en",
      repoWithDemo
    );
    assert.equal(eligRes.results.length, 0);

    const directEval = evaluateAllEligibleSchemes(DEMO_SCHEMES, {
      stateCode: "MH",
      farmerType: "SMALL",
      tenure: "OWNER",
      activities: [],
    });
    assert.equal(directEval.length, 0);
  });

  it("supports isolated demo queries, detail, search, eligibility, states, and coverage without PostgreSQL", () => {
    const paged = queryDemoSchemes({ state: "MH", page: 1, limit: 4 }, "en");
    assert.ok(paged.items.length > 0);
    assert.ok(paged.items.every((s) => s.isDemoSample && s.isDemoFixture));

    const first = getDemoSchemeBySlug(paged.items[0]!.slug);
    assert.ok(first);
    assert.equal(first.isDemoSample, true);

    const suggest = suggestDemoSchemes("kisan", { limit: 5, locale: "en" });
    assert.ok(suggest.suggestions.length > 0);

    const elig = evaluateDemoEligibility({
      stateCode: "MH",
      farmerType: "SMALL",
      tenure: "OWNER",
      landRange: "UP_TO_2_ACRES",
      bankStatus: "YES_AADHAAR_SEEDED",
      activities: [],
    });
    assert.equal(elig.length, DEMO_SCHEMES.length);
    assert.ok(elig.some((r) => r.outcome === "LIKELY" || r.outcome === "MAYBE"));

    const mh = getDemoStateByCode("mh");
    assert.ok(mh);
    assert.equal(mh.code, "MH");

    const cov = getDemoCoverage({ locale: "en" });
    assert.equal(cov.national.totalStatesAndUts, 36);
    assert.equal(cov.national.centralVerified, 0);
    assert.equal(cov.national.stateVerifiedTotal, 0);
    assert.ok(cov.limitations.disclaimer.includes(SAMPLE_DATA_LABEL));
  });

  it("returns 503 AUTH_NOT_CONFIGURED (not 500) when AUTH_SESSION_SECRET is missing in production and reports provider readiness cleanly", async () => {
    const prevSecret = process.env.AUTH_SESSION_SECRET;
    const prevDb = process.env.DATABASE_URL;
    const prevGoogleId = process.env.GOOGLE_CLIENT_ID;
    const prevGoogleSecret = process.env.GOOGLE_CLIENT_SECRET;

    delete process.env.AUTH_SESSION_SECRET;
    delete process.env.DATABASE_URL;
    delete process.env.GOOGLE_CLIENT_ID;
    delete process.env.GOOGLE_CLIENT_SECRET;

    try {
      const sessionRes = await handleAuthSessionRequest(
        new NextRequest("http://localhost:3000/api/v1/auth/session"),
        { nodeEnv: "production" }
      );
      assert.equal(sessionRes.status, 200);
      const sessionBody = (await sessionRes.json()) as {
        authenticated: boolean;
        providers: {
          databaseConfigured?: boolean;
          sessionSecretConfigured?: boolean;
          googleConfigured: boolean;
          emailConfigured: boolean;
          smsConfigured: boolean;
        };
      };
      assert.equal(sessionBody.authenticated, false);
      assert.equal(sessionBody.providers.databaseConfigured, false);
      assert.equal(sessionBody.providers.sessionSecretConfigured, false);
      assert.equal(sessionBody.providers.googleConfigured, false);
      assert.equal(sessionBody.providers.emailConfigured, false);
      assert.equal(sessionBody.providers.smsConfigured, false);

      const otpRes = await handleOtpRequest(
        new NextRequest("http://localhost:3000/api/v1/auth/otp/request", {
          method: "POST",
          body: JSON.stringify({
            channel: "EMAIL",
            email: "farmer@example.com",
          }),
        }),
        { repo: new InMemoryAuthRepository(), nodeEnv: "production" }
      );
      assert.equal(otpRes.status, 503);
      const otpBody = (await otpRes.json()) as { error: { code: string } };
      assert.equal(otpBody.error.code, "AUTH_NOT_CONFIGURED");

      const googleStartRes = await handleGoogleStartRequest(
        new NextRequest("http://localhost:3000/api/v1/auth/google/start"),
        { nodeEnv: "production" }
      );
      assert.equal(googleStartRes.status, 302);
      assert.ok(
        googleStartRes.headers
          .get("location")
          ?.includes("authError=GOOGLE_OAUTH_NOT_CONFIGURED")
      );

      const healthRes = await handleHealthRequest(
        new NextRequest("http://localhost:3000/api/v1/health")
      );
      assert.equal(healthRes.status, 200);
      const healthBody = (await healthRes.json()) as {
        status: string;
        database: { configured: boolean; connected: boolean; status: string };
      };
      assert.equal(healthBody.status, "degraded");
      assert.equal(healthBody.database.configured, false);
      assert.equal(healthBody.database.connected, false);
      assert.equal(healthBody.database.status, "NOT_CONFIGURED");
    } finally {
      if (prevSecret !== undefined) process.env.AUTH_SESSION_SECRET = prevSecret;
      if (prevDb !== undefined) process.env.DATABASE_URL = prevDb;
      if (prevGoogleId !== undefined) process.env.GOOGLE_CLIENT_ID = prevGoogleId;
      if (prevGoogleSecret !== undefined) {
        process.env.GOOGLE_CLIENT_SECRET = prevGoogleSecret;
      }
    }
  });
});
