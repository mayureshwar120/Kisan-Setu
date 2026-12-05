import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { NextRequest } from "next/server";
import { parseAcceptLanguage } from "@/lib/api/http";
import {
  handleCoverageRequest,
  handleHealthRequest,
  handleSchemeDetailRequest,
  handleSchemesListRequest,
  handleSearchSuggestRequest,
  handleStatesRequest,
} from "@/lib/api/routeHandlers";
import { InMemoryPublicDataRepository } from "./helpers/mockRepositories";

describe("Accept-Language Resolution", () => {
  it("parses quality weights and regional tags properly", () => {
    assert.equal(parseAcceptLanguage("mr-IN,mr;q=0.9,hi;q=0.8,en;q=0.7"), "mr");
    assert.equal(parseAcceptLanguage("fr-FR,hi;q=0.8,en;q=0.7"), "hi");
    assert.equal(parseAcceptLanguage("en-US;q=0.9,hi;q=0.5"), "en");
    assert.equal(parseAcceptLanguage("de-DE,fr-FR"), "en");
    assert.equal(parseAcceptLanguage(undefined), "en");
  });
});

describe("Public Scheme APIs: Search, Filters, Pagination, Sorting, Validation", () => {
  const repo = new InMemoryPublicDataRepository();

  it("filters by search query (en/hi/mr), sector, category, state, district, and deadlineOnly", async () => {
    // Search in Marathi with Accept-Language: mr
    const reqMr = new NextRequest(
      "http://localhost:3000/api/v1/schemes?q=%E0%A4%AA%E0%A5%80%E0%A4%8F%E0%A4%AE",
      { headers: { "accept-language": "mr-IN,mr;q=0.9" } }
    );
    const resMr = await handleSchemesListRequest(reqMr, repo);
    assert.equal(resMr.status, 200);
    assert.equal(resMr.headers.get("content-language"), "mr");
    assert.equal(resMr.headers.get("vary"), "Accept-Language");
    const jsonMr = await resMr.json();
    assert.equal(jsonMr.meta.locale, "mr");
    assert.equal(jsonMr.items.length, 1);
    assert.equal(jsonMr.items[0].slug, "pm-kisan-verified-test");

    // Sector filter
    const reqSector = new NextRequest(
      "http://localhost:3000/api/v1/schemes?sector=irrigation"
    );
    const resSector = await handleSchemesListRequest(reqSector, repo);
    const jsonSector = await resSector.json();
    assert.equal(jsonSector.items.length, 1);
    assert.equal(jsonSector.items[0].slug, "mh-drip-irrigation-subsidy-test");

    // Category filter (BenefitType alias)
    const reqCategory = new NextRequest(
      "http://localhost:3000/api/v1/schemes?category=SUBSIDY"
    );
    const resCategory = await handleSchemesListRequest(reqCategory, repo);
    const jsonCategory = await resCategory.json();
    assert.equal(jsonCategory.items.length, 1);
    assert.equal(jsonCategory.items[0].benefitType, "SUBSIDY");

    // State + district filter (includes CENTRAL + matching MH district)
    const reqState = new NextRequest(
      "http://localhost:3000/api/v1/schemes?state=MH&district=MH-PUN"
    );
    const resState = await handleSchemesListRequest(reqState, repo);
    const jsonState = await resState.json();
    assert.equal(jsonState.items.length, 3);

    // District non-matching excludes MH-specific scheme restricted to MH-PUN/MH-NSK
    const reqOtherDist = new NextRequest(
      "http://localhost:3000/api/v1/schemes?state=MH&district=MH-NGP"
    );
    const resOtherDist = await handleSchemesListRequest(reqOtherDist, repo);
    const jsonOtherDist = await resOtherDist.json();
    assert.equal(
      jsonOtherDist.items.some(
        (s: { slug: string }) => s.slug === "mh-drip-irrigation-subsidy-test"
      ),
      false
    );

    // Deadline only
    const reqDeadline = new NextRequest(
      "http://localhost:3000/api/v1/schemes?deadlineOnly=true"
    );
    const resDeadline = await handleSchemesListRequest(reqDeadline, repo);
    const jsonDeadline = await resDeadline.json();
    assert.equal(jsonDeadline.items.length, 1);
    assert.equal(jsonDeadline.items[0].slug, "mh-drip-irrigation-subsidy-test");
  });

  it("supports pagination and sorting cleanly", async () => {
    const reqPage1 = new NextRequest(
      "http://localhost:3000/api/v1/schemes?sort=benefit&page=1&limit=2"
    );
    const resPage1 = await handleSchemesListRequest(reqPage1, repo);
    const p1 = await resPage1.json();

    assert.equal(p1.items.length, 2);
    assert.equal(p1.items[0].maxBenefitInr, 75000);
    assert.equal(p1.items[1].maxBenefitInr, 10000);
    assert.deepEqual(p1.pagination, {
      page: 1,
      limit: 2,
      totalItems: 3,
      totalPages: 2,
      hasNextPage: true,
      hasPrevPage: false,
    });

    const reqPage2 = new NextRequest(
      "http://localhost:3000/api/v1/schemes?sort=benefit&page=2&limit=2"
    );
    const resPage2 = await handleSchemesListRequest(reqPage2, repo);
    const p2 = await resPage2.json();

    assert.equal(p2.items.length, 1);
    assert.equal(p2.items[0].maxBenefitInr, 6000);
    assert.deepEqual(p2.pagination, {
      page: 2,
      limit: 2,
      totalItems: 3,
      totalPages: 2,
      hasNextPage: false,
      hasPrevPage: true,
    });
  });

  it("returns 400 VALIDATION_ERROR for invalid query params or malformed slug", async () => {
    const badPageReq = new NextRequest(
      "http://localhost:3000/api/v1/schemes?page=0&limit=500&sort=invalid"
    );
    const badPageRes = await handleSchemesListRequest(badPageReq, repo);
    assert.equal(badPageRes.status, 400);
    const badPageJson = await badPageRes.json();
    assert.equal(badPageJson.error.code, "VALIDATION_ERROR");
    assert.ok(Array.isArray(badPageJson.error.details));

    const badSlugReq = new NextRequest(
      "http://localhost:3000/api/v1/schemes/bad%20slug!"
    );
    const badSlugRes = await handleSchemeDetailRequest(
      badSlugReq,
      "bad slug!",
      repo
    );
    assert.equal(badSlugRes.status, 400);
    const badSlugJson = await badSlugRes.json();
    assert.equal(badSlugJson.error.code, "VALIDATION_ERROR");
  });

  it("returns scheme detail with complete TrustEnvelope", async () => {
    const req = new NextRequest(
      "http://localhost:3000/api/v1/schemes/pm-kisan-verified-test",
      { headers: { "accept-language": "hi" } }
    );
    const res = await handleSchemeDetailRequest(
      req,
      "pm-kisan-verified-test",
      repo
    );
    assert.equal(res.status, 200);
    assert.equal(res.headers.get("content-language"), "hi");
    const json = await res.json();
    assert.equal(json.scheme.slug, "pm-kisan-verified-test");
    assert.equal(json.trust.class, "VERIFIED");
    assert.equal(json.trust.verificationState, "VERIFIED");
    assert.equal(json.trust.schemeVersion, "v1.0");
    assert.ok(json.trust.verifiedAt);
    assert.ok(json.trust.expiresAt);
    assert.ok(json.trust.sources.length > 0);
  });

  it("returns localized search suggestions with trust metadata", async () => {
    const req = new NextRequest(
      "http://localhost:3000/api/v1/search/suggest?q=drip&limit=5",
      { headers: { "accept-language": "mr" } }
    );
    const res = await handleSearchSuggestRequest(req, repo);
    assert.equal(res.status, 200);
    const json = await res.json();
    assert.equal(json.count, 1);
    assert.equal(json.suggestions[0].slug, "mh-drip-irrigation-subsidy-test");
    assert.equal(
      json.suggestions[0].localizedName,
      "महाराष्ट्र सूक्ष्म सिंचन अनुदान"
    );
    assert.equal(json.suggestions[0].trust.class, "VERIFIED");
    assert.equal(json.suggestions[0].trust.schemeVersion, "v2.1");
  });

  it("serves /states, /coverage, and /health cleanly", async () => {
    const statesReq = new NextRequest(
      "http://localhost:3000/api/v1/states?type=STATE"
    );
    const statesRes = await handleStatesRequest(statesReq, repo);
    assert.equal(statesRes.status, 200);
    const statesJson = await statesRes.json();
    assert.equal(statesJson.total, 1);
    assert.equal(statesJson.items[0].code, "MH");

    const covReq = new NextRequest("http://localhost:3000/api/v1/coverage");
    const covRes = await handleCoverageRequest(covReq, repo);
    assert.equal(covRes.status, 200);
    const covJson = await covRes.json();
    assert.equal(covJson.national.centralVerified, 2);
    assert.equal(covJson.national.stateVerifiedTotal, 1);
    assert.equal(covJson.states.length, 2);

    const healthReq = new NextRequest("http://localhost:3000/api/v1/health");
    const healthRes = await handleHealthRequest(healthReq, repo);
    assert.equal(healthRes.status, 200);
    const healthJson = await healthRes.json();
    assert.equal(healthJson.status, "ok");
    assert.equal(healthJson.database.connected, true);

    const degradedRepo = new InMemoryPublicDataRepository({
      health: {
        configured: false,
        connected: false,
        status: "NOT_CONFIGURED",
        message: "DATABASE_URL is not configured.",
      },
    });
    const degradedRes = await handleHealthRequest(healthReq, degradedRepo);
    assert.equal(degradedRes.status, 200);
    const degradedJson = await degradedRes.json();
    assert.equal(degradedJson.status, "degraded");
    assert.equal(degradedJson.database.status, "NOT_CONFIGURED");
  });
});
