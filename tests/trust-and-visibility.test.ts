import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { NextRequest } from "next/server";
import {
  buildPreliminaryEligibilityTrustEnvelope,
  buildSchemeTrustEnvelope,
  isSchemeVersionPubliclyVisible,
  PRELIMINARY_ELIGIBILITY_DISCLAIMER,
} from "@/services/trust/trustEnvelope";
import {
  getPublicSchemeBySlug,
  queryPublicSchemes,
  suggestPublicSchemes,
} from "@/services/schemes/publicSchemeService";
import {
  handleSchemeDetailRequest,
  handleSchemesListRequest,
} from "@/lib/api/routeHandlers";
import {
  InMemoryPublicDataRepository,
  TEST_NOW,
} from "./helpers/mockRepositories";

describe("Trust Envelope Construction", () => {
  it("constructs a complete VERIFIED TrustEnvelope with version, dates, and sources", () => {
    const sources = [
      {
        id: "src-1",
        title: "PM-KISAN Guidelines",
        publisher: "MoA GoI",
        kind: "GUIDELINE" as const,
        url: "https://pmkisan.gov.in",
        retrievedAt: "2026-11-20T00:00:00.000Z",
        locator: "Section 2",
      },
    ];

    const trust = buildSchemeTrustEnvelope({
      verificationState: "VERIFIED",
      verifiedAt: "2026-11-20T00:00:00.000Z",
      expiresAt: "2027-02-20T00:00:00.000Z",
      sources,
      schemeVersion: "v1.2",
      fetchedAt: TEST_NOW,
    });

    assert.equal(trust.class, "VERIFIED");
    assert.equal(trust.verificationState, "VERIFIED");
    assert.equal(trust.schemeVersion, "v1.2");
    assert.equal(trust.verifiedAt, "2026-11-20T00:00:00.000Z");
    assert.equal(trust.expiresAt, "2027-02-20T00:00:00.000Z");
    assert.equal(trust.sources.length, 1);
    assert.equal(trust.sources[0]?.locator, "Section 2");
    assert.equal(trust.fetchedAt, TEST_NOW.toISOString());
  });

  it("never presents preliminary eligibility as government-confirmed", () => {
    const schemeTrust = buildSchemeTrustEnvelope({
      verificationState: "VERIFIED",
      verifiedAt: "2026-11-20T00:00:00.000Z",
      expiresAt: "2027-02-20T00:00:00.000Z",
      sources: [],
      schemeVersion: "v1.0",
      fetchedAt: TEST_NOW,
    });

    const evalTrust = buildPreliminaryEligibilityTrustEnvelope(
      schemeTrust,
      "2026.11.24-p1",
      TEST_NOW
    );

    assert.equal(evalTrust.class, "PRELIMINARY");
    assert.notEqual(evalTrust.class, "VERIFIED");
    assert.notEqual(evalTrust.class, "LIVE_CONFIRMED");
    assert.equal(evalTrust.isGovernmentConfirmed, false);
    assert.equal(evalTrust.rulesetVersion, "2026.11.24-p1");
    assert.equal(evalTrust.schemeVersion, "v1.0");
    assert.equal(evalTrust.disclaimer, PRELIMINARY_ELIGIBILITY_DISCLAIMER);
  });
});

describe("Verified-Only & Non-Expired Public Visibility", () => {
  it("isSchemeVersionPubliclyVisible enforces VERIFIED and non-expired strictly", () => {
    const future = new Date(TEST_NOW.getTime() + 86_400_000);
    const past = new Date(TEST_NOW.getTime() - 86_400_000);

    assert.equal(
      isSchemeVersionPubliclyVisible(
        { verificationState: "VERIFIED", expiresAt: future },
        TEST_NOW
      ),
      true
    );
    assert.equal(
      isSchemeVersionPubliclyVisible(
        { verificationState: "VERIFIED", expiresAt: past },
        TEST_NOW
      ),
      false
    );
    assert.equal(
      isSchemeVersionPubliclyVisible(
        { verificationState: "VERIFIED", expiresAt: TEST_NOW },
        TEST_NOW
      ),
      false
    );
    assert.equal(
      isSchemeVersionPubliclyVisible(
        { verificationState: "VERIFIED", expiresAt: null },
        TEST_NOW
      ),
      false
    );
    for (const state of ["UNVERIFIED", "UNDER_REVIEW", "STALE", "WITHDRAWN"]) {
      assert.equal(
        isSchemeVersionPubliclyVisible(
          { verificationState: state, expiresAt: future },
          TEST_NOW
        ),
        false
      );
    }
  });

  it("public list, detail, and suggest endpoints exclude unverified, stale, and expired schemes", async () => {
    const repo = new InMemoryPublicDataRepository();

    const listRes = await queryPublicSchemes(
      { page: 1, sort: "relevance", deadlineOnly: false },
      "en",
      repo,
      TEST_NOW
    );

    assert.equal(listRes.items.length, 3);
    assert.ok(
      listRes.items.every(
        (s) =>
          s.trust.verificationState === "VERIFIED" &&
          s.trust.class === "VERIFIED" &&
          Boolean(s.trust.schemeVersion) &&
          Boolean(s.trust.verifiedAt) &&
          Boolean(s.trust.expiresAt)
      )
    );
    const slugs = listRes.items.map((s) => s.slug);
    assert.equal(slugs.includes("expired-verified-scheme"), false);
    assert.equal(slugs.includes("unverified-draft-scheme"), false);
    assert.equal(slugs.includes("stale-scheme-test"), false);

    // Detail endpoint rejects non-verified & expired schemes
    assert.equal(
      await getPublicSchemeBySlug("expired-verified-scheme", "en", repo, TEST_NOW),
      null
    );
    assert.equal(
      await getPublicSchemeBySlug("unverified-draft-scheme", "en", repo, TEST_NOW),
      null
    );
    assert.equal(
      await getPublicSchemeBySlug("stale-scheme-test", "en", repo, TEST_NOW),
      null
    );

    // Suggest endpoint excludes them too
    const suggest = await suggestPublicSchemes(
      { q: "scheme", limit: 10 },
      "en",
      repo,
      TEST_NOW
    );
    assert.equal(
      suggest.suggestions.some((s) => s.slug === "unverified-draft-scheme"),
      false
    );
    assert.equal(
      suggest.suggestions.some((s) => s.slug === "expired-verified-scheme"),
      false
    );
  });

  it("HTTP route handlers return 404 for unverified/expired slugs and verified-only list", async () => {
    const repo = new InMemoryPublicDataRepository();

    const reqList = new NextRequest("http://localhost:3000/api/v1/schemes");
    const resList = await handleSchemesListRequest(reqList, repo);
    assert.equal(resList.status, 200);
    const listJson = await resList.json();
    assert.equal(listJson.items.length, 3);
    assert.equal(listJson.trust.verifiedOnly, true);

    const reqExpired = new NextRequest(
      "http://localhost:3000/api/v1/schemes/expired-verified-scheme"
    );
    const resExpired = await handleSchemeDetailRequest(
      reqExpired,
      "expired-verified-scheme",
      repo
    );
    assert.equal(resExpired.status, 404);
    const errJson = await resExpired.json();
    assert.equal(errJson.error.code, "SCHEME_NOT_FOUND");
  });
});
