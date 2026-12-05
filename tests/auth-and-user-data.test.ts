import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { NextRequest } from "next/server";
import {
  handleAuthSessionRequest,
  handleGoogleCallbackRequest,
  handleGoogleStartRequest,
  handleLogoutRequest,
  handleMeAccountDeleteRequest,
  handleMeApplicationUpdateRequest,
  handleMeApplicationsCreateRequest,
  handleMeDataGetRequest,
  handleMeEligibilityHistoryRequest,
  handleMePreferencesPatchRequest,
  handleMeRecentlyViewedRequest,
  handleMeReminderDeleteRequest,
  handleMeRemindersCreateRequest,
  handleMeReminderToggleRequest,
  handleMeSavedSchemeToggleRequest,
  handleOtpRequest,
  handleOtpVerifyRequest,
  type AuthRouteDeps,
} from "@/lib/api/authRouteHandlers";
import {
  handleEligibilityEvaluateRequest,
  handleSchemesListRequest,
  handleSourcesListRequest,
} from "@/lib/api/routeHandlers";
import type { EmailOtpProvider } from "@/lib/auth/providers/email";
import type { SmsOtpProvider } from "@/lib/auth/providers/sms";
import { SESSION_COOKIE_NAME } from "@/lib/auth/session";
import { InMemoryAuthRepository } from "./helpers/mockAuthRepository";
import {
  InMemoryPublicDataRepository,
  InMemorySourceManagementRepository,
} from "./helpers/mockRepositories";

const TEST_SECRET = "test-session-secret-minimum-32-characters-long-1234";

function createTestDeps(nowRef: { current: Date }) {
  const repo = new InMemoryAuthRepository();
  const sentSms: { phoneE164: string; otp: string }[] = [];
  const sentEmails: { email: string; otp: string }[] = [];

  const smsProvider: SmsOtpProvider = {
    name: "test-sms",
    mode: "LIVE",
    async sendOtp(params) {
      sentSms.push({ phoneE164: params.phoneE164, otp: params.otp });
      return { provider: "test-sms", mode: "LIVE", messageId: "sms-1" };
    },
  };

  const emailProvider: EmailOtpProvider = {
    name: "test-email",
    mode: "LIVE",
    async sendOtp(params) {
      sentEmails.push({ email: params.email, otp: params.otp });
      return { provider: "test-email", mode: "LIVE", messageId: "mail-1" };
    },
  };

  const deps: AuthRouteDeps = {
    repo,
    smsProvider,
    emailProvider,
    nodeEnv: "test",
    now: () => nowRef.current,
    sessionSecret: TEST_SECRET,
  };

  return { repo, sentSms, sentEmails, deps };
}

function extractCookieValue(
  setCookieHeader: string | null,
  cookieName: string
): string | null {
  if (!setCookieHeader) return null;
  const match = setCookieHeader.match(new RegExp(`${cookieName}=([^;]+)`));
  return match?.[1] ?? null;
}

describe("KisanSetu Authentication, Guest Access, Linking & Ownership", () => {
  it("allows full guest access to schemes & eligibility while blocking guest server persistence", async () => {
    const publicRepo = new InMemoryPublicDataRepository();
    const schemesRes = await handleSchemesListRequest(
      new NextRequest("http://localhost:3000/api/v1/schemes"),
      publicRepo
    );
    assert.equal(schemesRes.status, 200);

    const eligRes = await handleEligibilityEvaluateRequest(
      new NextRequest("http://localhost:3000/api/v1/eligibility/evaluate", {
        method: "POST",
        body: JSON.stringify({
          profile: { stateCode: "MH", activities: ["crops"] },
        }),
      }),
      publicRepo
    );
    assert.equal(eligRes.status, 200);

    const { repo, deps } = createTestDeps({ current: new Date() });
    const sessionRes = await handleAuthSessionRequest(
      new NextRequest("http://localhost:3000/api/v1/auth/session"),
      deps
    );
    assert.equal(sessionRes.status, 200);
    const sessionJson = await sessionRes.json();
    assert.equal(sessionJson.authenticated, false);
    assert.equal(sessionJson.user, null);
    assert.equal(repo.users.size, 0);

    // Guest attempts to write to personal endpoints must receive 401 and create no account
    const saveRes = await handleMeSavedSchemeToggleRequest(
      new NextRequest("http://localhost:3000/api/v1/me/saved-schemes", {
        method: "POST",
        body: JSON.stringify({ schemeId: "sch-pmkisan" }),
      }),
      deps
    );
    assert.equal(saveRes.status, 401);
    assert.equal(repo.users.size, 0);
  });

  it("handles Mobile OTP (+91) generation, verification, hashing, and never exposes OTP in production", async () => {
    const nowRef = { current: new Date("2026-12-05T10:00:00Z") };
    const { repo, sentSms, deps } = createTestDeps(nowRef);

    // Invalid Indian number rejected
    const badReq = new NextRequest("http://localhost:3000/api/v1/auth/otp/request", {
      method: "POST",
      body: JSON.stringify({
        channel: "SMS",
        countryCode: "+91",
        phone: "1234567890",
      }),
    });
    assert.equal((await handleOtpRequest(badReq, deps)).status, 400);

    // Valid +91 number succeeds and does not return OTP in production
    const reqOtp = new NextRequest("http://localhost:3000/api/v1/auth/otp/request", {
      method: "POST",
      headers: { "x-forwarded-for": "203.0.113.10" },
      body: JSON.stringify({
        channel: "SMS",
        countryCode: "+91",
        phone: "9822014210",
      }),
    });
    const prodDeps: AuthRouteDeps = { ...deps, nodeEnv: "production" };
    const otpRes = await handleOtpRequest(reqOtp, prodDeps);
    assert.equal(otpRes.status, 200);
    const otpBody = await otpRes.json();
    assert.equal(otpBody.channel, "SMS");
    assert.equal(otpBody.devMockOtp, undefined);
    assert.equal(sentSms.length, 1);
    assert.equal(sentSms[0]?.phoneE164, "+919822014210");
    assert.match(sentSms[0]!.otp, /^\d{6}$/);

    // Verify stored OTP challenge is hashed (never plaintext)
    assert.equal(repo.challenges.length, 1);
    assert.notEqual(repo.challenges[0]!.codeHash, sentSms[0]!.otp);

    // Verify OTP and create user + HttpOnly session cookie
    const verifyReq = new NextRequest("http://localhost:3000/api/v1/auth/otp/verify", {
      method: "POST",
      headers: { "x-forwarded-for": "203.0.113.10" },
      body: JSON.stringify({
        channel: "SMS",
        countryCode: "+91",
        phone: "9822014210",
        otp: sentSms[0]!.otp,
      }),
    });
    const verifyRes = await handleOtpVerifyRequest(verifyReq, prodDeps);
    assert.equal(verifyRes.status, 200);
    const verifyJson = await verifyRes.json();
    assert.equal(verifyJson.authenticated, true);
    assert.equal(verifyJson.user.phoneE164, "+919822014210");
    assert.equal(verifyJson.user.phoneVerified, true);
    assert.equal(verifyJson.user.role, "FARMER");
    const setCookie = verifyRes.headers.get("set-cookie");
    assert.ok(setCookie?.includes(`${SESSION_COOKIE_NAME}=`));
    assert.ok(setCookie?.includes("HttpOnly"));
  });

  it("enforces OTP expiration (5m), max 5 attempts, reuse prevention, invalidation on resend, cooldown & rate limits", async () => {
    const nowRef = { current: new Date("2026-12-05T10:00:00Z") };
    const { sentEmails, deps } = createTestDeps(nowRef);

    // 1. Request Email OTP
    const res1 = await handleOtpRequest(
      new NextRequest("http://localhost:3000/api/v1/auth/otp/request", {
        method: "POST",
        headers: { "x-forwarded-for": "198.51.100.5" },
        body: JSON.stringify({ channel: "EMAIL", email: "farmer@example.com" }),
      }),
      deps
    );
    assert.equal(res1.status, 200);
    const firstOtp = sentEmails[0]!.otp;

    // 2. Resend cooldown enforced within 45s
    nowRef.current = new Date("2026-12-05T10:00:15Z");
    const cooldownRes = await handleOtpRequest(
      new NextRequest("http://localhost:3000/api/v1/auth/otp/request", {
        method: "POST",
        headers: { "x-forwarded-for": "198.51.100.5" },
        body: JSON.stringify({ channel: "EMAIL", email: "farmer@example.com" }),
      }),
      deps
    );
    assert.equal(cooldownRes.status, 429);
    assert.equal((await cooldownRes.json()).error.code, "OTP_RESEND_COOLDOWN");

    // 3. After cooldown, requesting new OTP invalidates the previous OTP
    nowRef.current = new Date("2026-12-05T10:00:50Z");
    const res2 = await handleOtpRequest(
      new NextRequest("http://localhost:3000/api/v1/auth/otp/request", {
        method: "POST",
        headers: { "x-forwarded-for": "198.51.100.5" },
        body: JSON.stringify({ channel: "EMAIL", email: "farmer@example.com" }),
      }),
      deps
    );
    assert.equal(res2.status, 200);
    const secondOtp = sentEmails[1]!.otp;

    if (firstOtp !== secondOtp) {
      const oldOtpTry = await handleOtpVerifyRequest(
        new NextRequest("http://localhost:3000/api/v1/auth/otp/verify", {
          method: "POST",
          body: JSON.stringify({
            channel: "EMAIL",
            email: "farmer@example.com",
            otp: firstOtp,
          }),
        }),
        deps
      );
      assert.equal(oldOtpTry.status, 400);
    }

    // 4. OTP Expiration after 5 minutes
    nowRef.current = new Date("2026-12-05T10:06:00Z");
    const expiredRes = await handleOtpVerifyRequest(
      new NextRequest("http://localhost:3000/api/v1/auth/otp/verify", {
        method: "POST",
        body: JSON.stringify({
          channel: "EMAIL",
          email: "farmer@example.com",
          otp: secondOtp,
        }),
      }),
      deps
    );
    assert.equal(expiredRes.status, 400);
    assert.equal((await expiredRes.json()).error.code, "OTP_EXPIRED");

    // 5. Max 5 incorrect attempts locks out the challenge
    const res3 = await handleOtpRequest(
      new NextRequest("http://localhost:3000/api/v1/auth/otp/request", {
        method: "POST",
        headers: { "x-forwarded-for": "198.51.100.5" },
        body: JSON.stringify({ channel: "EMAIL", email: "farmer@example.com" }),
      }),
      deps
    );
    assert.equal(res3.status, 200);
    const thirdOtp = sentEmails[2]!.otp;
    const wrongOtp = thirdOtp === "000000" ? "111111" : "000000";

    for (let attempt = 1; attempt <= 4; attempt++) {
      const failRes = await handleOtpVerifyRequest(
        new NextRequest("http://localhost:3000/api/v1/auth/otp/verify", {
          method: "POST",
          body: JSON.stringify({
            channel: "EMAIL",
            email: "farmer@example.com",
            otp: wrongOtp,
          }),
        }),
        deps
      );
      assert.equal(failRes.status, 400);
      assert.equal((await failRes.json()).error.code, "OTP_INCORRECT");
    }

    // 5th wrong attempt triggers OTP_MAX_ATTEMPTS
    const fifthRes = await handleOtpVerifyRequest(
      new NextRequest("http://localhost:3000/api/v1/auth/otp/verify", {
        method: "POST",
        body: JSON.stringify({
          channel: "EMAIL",
          email: "farmer@example.com",
          otp: wrongOtp,
        }),
      }),
      deps
    );
    assert.equal(fifthRes.status, 429);
    assert.equal((await fifthRes.json()).error.code, "OTP_MAX_ATTEMPTS");

    // Even correct OTP is now rejected because challenge is invalidated
    const afterLockRes = await handleOtpVerifyRequest(
      new NextRequest("http://localhost:3000/api/v1/auth/otp/verify", {
        method: "POST",
        body: JSON.stringify({
          channel: "EMAIL",
          email: "farmer@example.com",
          otp: thirdOtp,
        }),
      }),
      deps
    );
    assert.equal(afterLockRes.status, 400);

    // 6. OTP reuse prevention on valid verification
    nowRef.current = new Date("2026-12-05T10:07:00Z");
    const res4 = await handleOtpRequest(
      new NextRequest("http://localhost:3000/api/v1/auth/otp/request", {
        method: "POST",
        headers: { "x-forwarded-for": "198.51.100.5" },
        body: JSON.stringify({ channel: "EMAIL", email: "farmer@example.com" }),
      }),
      deps
    );
    assert.equal(res4.status, 200);
    const fourthOtp = sentEmails[3]!.otp;

    const okVerify = await handleOtpVerifyRequest(
      new NextRequest("http://localhost:3000/api/v1/auth/otp/verify", {
        method: "POST",
        body: JSON.stringify({
          channel: "EMAIL",
          email: "farmer@example.com",
          otp: fourthOtp,
        }),
      }),
      deps
    );
    assert.equal(okVerify.status, 200);

    // Reusing same OTP must fail
    const replayVerify = await handleOtpVerifyRequest(
      new NextRequest("http://localhost:3000/api/v1/auth/otp/verify", {
        method: "POST",
        body: JSON.stringify({
          channel: "EMAIL",
          email: "farmer@example.com",
          otp: fourthOtp,
        }),
      }),
      deps
    );
    assert.equal(replayVerify.status, 400);

    // 7. Rate limit after 5 sends to same email within 15m window
    nowRef.current = new Date("2026-12-05T10:08:00Z");
    const res5 = await handleOtpRequest(
      new NextRequest("http://localhost:3000/api/v1/auth/otp/request", {
        method: "POST",
        headers: { "x-forwarded-for": "198.51.100.5" },
        body: JSON.stringify({ channel: "EMAIL", email: "farmer@example.com" }),
      }),
      deps
    );
    assert.equal(res5.status, 200);

    nowRef.current = new Date("2026-12-05T10:09:00Z");
    const rateLimitedRes = await handleOtpRequest(
      new NextRequest("http://localhost:3000/api/v1/auth/otp/request", {
        method: "POST",
        headers: { "x-forwarded-for": "198.51.100.5" },
        body: JSON.stringify({ channel: "EMAIL", email: "farmer@example.com" }),
      }),
      deps
    );
    assert.equal(rateLimitedRes.status, 429);
    assert.equal((await rateLimitedRes.json()).error.code, "RATE_LIMIT_EXCEEDED");
  });

  it("handles Google OAuth, prevents duplicate accounts on verified email, and blocks unverified email linking", async () => {
    const nowRef = { current: new Date("2026-12-05T11:00:00Z") };
    const { repo, sentEmails, deps } = createTestDeps(nowRef);

    const googleConfig = {
      clientId: "test-google-client-id",
      clientSecret: "test-google-client-secret",
      redirectUri: "http://localhost:3000/api/v1/auth/google/callback",
    };

    // Unconfigured Google OAuth fails cleanly
    const unconfRes = await handleGoogleStartRequest(
      new NextRequest("http://localhost:3000/api/v1/auth/google/start", {
        headers: { Accept: "application/json" },
      }),
      deps
    );
    assert.equal(unconfRes.status, 503);

    // Start Google OAuth
    const startRes = await handleGoogleStartRequest(
      new NextRequest("http://localhost:3000/api/v1/auth/google/start?mode=login&next=/me/saved"),
      { ...deps, googleConfig }
    );
    assert.equal(startRes.status, 302);
    const location = startRes.headers.get("location")!;
    assert.ok(location.startsWith("https://accounts.google.com/o/oauth2/v2/auth"));
    const stateParam = new URL(location).searchParams.get("state")!;
    const txCookie = extractCookieValue(startRes.headers.get("set-cookie"), "ks_oauth_tx")!;
    assert.ok(txCookie);

    // Unverified Google email must be rejected and NOT create/link account
    const unverifiedCb = await handleGoogleCallbackRequest(
      new NextRequest(
        `http://localhost:3000/api/v1/auth/google/callback?code=auth-code&state=${stateParam}`,
        { headers: { cookie: `ks_oauth_tx=${txCookie}` } }
      ),
      {
        ...deps,
        googleConfig,
        googleExchangeFn: async () => ({
          sub: "g-unverified",
          email: "asha@example.com",
          emailVerified: false,
          name: "Asha",
          picture: null,
        }),
      }
    );
    assert.equal(unverifiedCb.status, 302);
    assert.ok(
      unverifiedCb.headers
        .get("location")
        ?.includes("authError=UNVERIFIED_GOOGLE_EMAIL")
    );
    assert.equal(repo.users.size, 0);

    // Verified Google login succeeds
    const verifiedCb = await handleGoogleCallbackRequest(
      new NextRequest(
        `http://localhost:3000/api/v1/auth/google/callback?code=auth-code&state=${stateParam}`,
        { headers: { cookie: `ks_oauth_tx=${txCookie}` } }
      ),
      {
        ...deps,
        googleConfig,
        googleExchangeFn: async () => ({
          sub: "g-sub-123",
          email: "asha@example.com",
          emailVerified: true,
          name: "Asha Farmer",
          picture: null,
        }),
      }
    );
    assert.equal(verifiedCb.status, 302);
    assert.equal(
      verifiedCb.headers.get("location"),
      "http://localhost:3000/me/saved"
    );
    const googleSessionToken = extractCookieValue(
      verifiedCb.headers.get("set-cookie"),
      SESSION_COOKIE_NAME
    )!;
    assert.ok(googleSessionToken);
    assert.equal(repo.users.size, 1);
    const firstUserId = Array.from(repo.users.keys())[0]!;

    // Later Email OTP login with SAME verified email links to the SAME user (no duplicate!)
    await handleOtpRequest(
      new NextRequest("http://localhost:3000/api/v1/auth/otp/request", {
        method: "POST",
        body: JSON.stringify({ channel: "EMAIL", email: "asha@example.com" }),
      }),
      deps
    );
    const emailVerifyRes = await handleOtpVerifyRequest(
      new NextRequest("http://localhost:3000/api/v1/auth/otp/verify", {
        method: "POST",
        body: JSON.stringify({
          channel: "EMAIL",
          email: "asha@example.com",
          otp: sentEmails[0]!.otp,
        }),
      }),
      deps
    );
    assert.equal(emailVerifyRes.status, 200);
    const emailUserJson = await emailVerifyRes.json();
    assert.equal(emailUserJson.user.id, firstUserId);
    assert.equal(repo.users.size, 1);
    assert.deepEqual(
      emailUserJson.user.connectedProviders.sort(),
      ["EMAIL_OTP", "GOOGLE"]
    );
  });

  it("links mobile number only after OTP verification and prevents one phone across two accounts", async () => {
    const nowRef = { current: new Date("2026-12-05T12:00:00Z") };
    const { sentEmails, sentSms, deps } = createTestDeps(nowRef);

    // User A signs in via Email
    await handleOtpRequest(
      new NextRequest("http://localhost:3000/api/v1/auth/otp/request", {
        method: "POST",
        body: JSON.stringify({ channel: "EMAIL", email: "usera@example.com" }),
      }),
      deps
    );
    const resA = await handleOtpVerifyRequest(
      new NextRequest("http://localhost:3000/api/v1/auth/otp/verify", {
        method: "POST",
        body: JSON.stringify({
          channel: "EMAIL",
          email: "usera@example.com",
          otp: sentEmails[0]!.otp,
        }),
      }),
      deps
    );
    const tokenA = extractCookieValue(
      resA.headers.get("set-cookie"),
      SESSION_COOKIE_NAME
    )!;

    // User A links +91 9822014210 via LINK_MOBILE
    const linkReqRes = await handleOtpRequest(
      new NextRequest("http://localhost:3000/api/v1/auth/otp/request", {
        method: "POST",
        headers: { cookie: `${SESSION_COOKIE_NAME}=${tokenA}` },
        body: JSON.stringify({
          channel: "SMS",
          purpose: "LINK_MOBILE",
          countryCode: "+91",
          phone: "9822014210",
        }),
      }),
      deps
    );
    assert.equal(linkReqRes.status, 200);

    // Before OTP verify, phone is NOT attached yet
    const preSess = await (
      await handleAuthSessionRequest(
        new NextRequest("http://localhost:3000/api/v1/auth/session", {
          headers: { cookie: `${SESSION_COOKIE_NAME}=${tokenA}` },
        }),
        deps
      )
    ).json();
    assert.equal(preSess.user.phoneVerified, false);

    // Verify LINK_MOBILE OTP -> phone attached to User A
    const linkVerifyRes = await handleOtpVerifyRequest(
      new NextRequest("http://localhost:3000/api/v1/auth/otp/verify", {
        method: "POST",
        headers: { cookie: `${SESSION_COOKIE_NAME}=${tokenA}` },
        body: JSON.stringify({
          channel: "SMS",
          purpose: "LINK_MOBILE",
          countryCode: "+91",
          phone: "9822014210",
          otp: sentSms[0]!.otp,
        }),
      }),
      deps
    );
    assert.equal(linkVerifyRes.status, 200);
    const linkedJson = await linkVerifyRes.json();
    assert.equal(linkedJson.user.phoneE164, "+919822014210");
    assert.equal(linkedJson.user.phoneVerified, true);

    // User B signs in via Email and tries to link the SAME phone -> 409 PHONE_ALREADY_LINKED
    await handleOtpRequest(
      new NextRequest("http://localhost:3000/api/v1/auth/otp/request", {
        method: "POST",
        body: JSON.stringify({ channel: "EMAIL", email: "userb@example.com" }),
      }),
      deps
    );
    const resB = await handleOtpVerifyRequest(
      new NextRequest("http://localhost:3000/api/v1/auth/otp/verify", {
        method: "POST",
        body: JSON.stringify({
          channel: "EMAIL",
          email: "userb@example.com",
          otp: sentEmails[1]!.otp,
        }),
      }),
      deps
    );
    const tokenB = extractCookieValue(
      resB.headers.get("set-cookie"),
      SESSION_COOKIE_NAME
    )!;

    const conflictRes = await handleOtpRequest(
      new NextRequest("http://localhost:3000/api/v1/auth/otp/request", {
        method: "POST",
        headers: { cookie: `${SESSION_COOKIE_NAME}=${tokenB}` },
        body: JSON.stringify({
          channel: "SMS",
          purpose: "LINK_MOBILE",
          countryCode: "+91",
          phone: "9822014210",
        }),
      }),
      deps
    );
    assert.equal(conflictRes.status, 409);
    assert.equal((await conflictRes.json()).error.code, "PHONE_ALREADY_LINKED");
  });

  it("enforces session expiration, logout revocation, private data ownership, and admin route protection", async () => {
    const nowRef = { current: new Date("2026-12-05T13:00:00Z") };
    const { sentSms, deps } = createTestDeps(nowRef);

    // Sign in User A & User B
    await handleOtpRequest(
      new NextRequest("http://localhost:3000/api/v1/auth/otp/request", {
        method: "POST",
        body: JSON.stringify({ channel: "SMS", phone: "9822014210" }),
      }),
      deps
    );
    const resA = await handleOtpVerifyRequest(
      new NextRequest("http://localhost:3000/api/v1/auth/otp/verify", {
        method: "POST",
        body: JSON.stringify({
          channel: "SMS",
          phone: "9822014210",
          otp: sentSms[0]!.otp,
        }),
      }),
      deps
    );
    const userA = (await resA.json()).user;
    const tokenA = extractCookieValue(
      resA.headers.get("set-cookie"),
      SESSION_COOKIE_NAME
    )!;

    await handleOtpRequest(
      new NextRequest("http://localhost:3000/api/v1/auth/otp/request", {
        method: "POST",
        body: JSON.stringify({ channel: "SMS", phone: "9765011223" }),
      }),
      deps
    );
    const resB = await handleOtpVerifyRequest(
      new NextRequest("http://localhost:3000/api/v1/auth/otp/verify", {
        method: "POST",
        body: JSON.stringify({
          channel: "SMS",
          phone: "9765011223",
          otp: sentSms[1]!.otp,
        }),
      }),
      deps
    );
    const tokenB = extractCookieValue(
      resB.headers.get("set-cookie"),
      SESSION_COOKIE_NAME
    )!;

    // User A saves scheme, recently viewed, eligibility history, preferences, application & reminder
    await handleMeSavedSchemeToggleRequest(
      new NextRequest("http://localhost:3000/api/v1/me/saved-schemes", {
        method: "POST",
        headers: { cookie: `${SESSION_COOKIE_NAME}=${tokenA}` },
        body: JSON.stringify({ schemeId: "sch-pmkisan", schemeSlug: "pm-kisan" }),
      }),
      deps
    );
    await handleMeRecentlyViewedRequest(
      new NextRequest("http://localhost:3000/api/v1/me/recently-viewed", {
        method: "POST",
        headers: { cookie: `${SESSION_COOKIE_NAME}=${tokenA}` },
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
        headers: { cookie: `${SESSION_COOKIE_NAME}=${tokenA}` },
        body: JSON.stringify({
          profileSnapshot: { stateCode: "MH", activities: ["FOOD_GRAINS"] },
          rulesetVersion: "v1.0",
          summaryCounts: { LIKELY: 2 },
          matchedSchemeSlugs: ["pm-kisan"],
        }),
      }),
      deps
    );
    await handleMePreferencesPatchRequest(
      new NextRequest("http://localhost:3000/api/v1/me/preferences", {
        method: "PATCH",
        headers: { cookie: `${SESSION_COOKIE_NAME}=${tokenA}` },
        body: JSON.stringify({ locale: "mr", outdoorMode: true }),
      }),
      deps
    );

    const appCreateRes = await handleMeApplicationsCreateRequest(
      new NextRequest("http://localhost:3000/api/v1/me/applications", {
        method: "POST",
        headers: { cookie: `${SESSION_COOKIE_NAME}=${tokenA}` },
        body: JSON.stringify({
          schemeId: "sch-pmkisan",
          schemeSlug: "pm-kisan",
          schemeName: { en: "PM-KISAN", hi: "PM-KISAN", mr: "PM-KISAN" },
          stage: "APPLIED",
          referenceNo: "MH-2026-101",
          nextAction: "Wait 14 days",
        }),
      }),
      deps
    );
    const appIdA = (await appCreateRes.json()).application.id as string;

    const remCreateRes = await handleMeRemindersCreateRequest(
      new NextRequest("http://localhost:3000/api/v1/me/reminders", {
        method: "POST",
        headers: { cookie: `${SESSION_COOKIE_NAME}=${tokenA}` },
        body: JSON.stringify({
          title: "Visit Talathi",
          dueDate: "2026-12-20",
          type: "DOCUMENT",
          channel: "IN_APP",
        }),
      }),
      deps
    );
    const remIdA = (await remCreateRes.json()).reminder.id as string;

    // User B sees none of User A's private data and cannot modify User A's records
    const dataB = await (
      await handleMeDataGetRequest(
        new NextRequest("http://localhost:3000/api/v1/me/data", {
          headers: { cookie: `${SESSION_COOKIE_NAME}=${tokenB}` },
        }),
        deps
      )
    ).json();
    assert.equal(dataB.data.savedSchemeIds.length, 0);
    assert.equal(dataB.data.applications.length, 0);
    assert.equal(dataB.data.reminders.length, 0);

    const hijackAppRes = await handleMeApplicationUpdateRequest(
      new NextRequest(`http://localhost:3000/api/v1/me/applications/${appIdA}`, {
        method: "PATCH",
        headers: { cookie: `${SESSION_COOKIE_NAME}=${tokenB}` },
        body: JSON.stringify({ stage: "APPROVED", note: "hijack" }),
      }),
      appIdA,
      deps
    );
    assert.equal(hijackAppRes.status, 404);

    const hijackRemToggle = await handleMeReminderToggleRequest(
      new NextRequest(`http://localhost:3000/api/v1/me/reminders/${remIdA}`, {
        method: "PATCH",
        headers: { cookie: `${SESSION_COOKIE_NAME}=${tokenB}` },
      }),
      remIdA,
      deps
    );
    assert.equal(hijackRemToggle.status, 404);

    const hijackRemDelete = await handleMeReminderDeleteRequest(
      new NextRequest(`http://localhost:3000/api/v1/me/reminders/${remIdA}`, {
        method: "DELETE",
        headers: { cookie: `${SESSION_COOKIE_NAME}=${tokenB}` },
      }),
      remIdA,
      deps
    );
    assert.equal(hijackRemDelete.status, 404);

    // Ordinary authenticated user (role FARMER) cannot access /api/v1/sources/*
    const srcRepo = new InMemorySourceManagementRepository();
    const adminAttempt = await handleSourcesListRequest(
      new NextRequest("http://localhost:3000/api/v1/sources"),
      srcRepo,
      { staffActor: { id: userA.id, role: userA.role }, nodeEnv: "test" }
    );
    assert.equal(adminAttempt.status, 403);
    assert.equal((await adminAttempt.json()).error.code, "FORBIDDEN");

    // Logout revokes session
    const logoutRes = await handleLogoutRequest(
      new NextRequest("http://localhost:3000/api/v1/auth/logout", {
        method: "POST",
        headers: { cookie: `${SESSION_COOKIE_NAME}=${tokenA}` },
      }),
      deps
    );
    assert.equal(logoutRes.status, 200);

    const afterLogout = await handleMeDataGetRequest(
      new NextRequest("http://localhost:3000/api/v1/me/data", {
        headers: { cookie: `${SESSION_COOKIE_NAME}=${tokenA}` },
      }),
      deps
    );
    assert.equal(afterLogout.status, 401);

    // Session expiration after 14 days
    nowRef.current = new Date("2026-12-25T13:00:00Z");
    const expiredSessionRes = await handleMeDataGetRequest(
      new NextRequest("http://localhost:3000/api/v1/me/data", {
        headers: { cookie: `${SESSION_COOKIE_NAME}=${tokenB}` },
      }),
      deps
    );
    assert.equal(expiredSessionRes.status, 401);

    // Account deletion removes user and session
    nowRef.current = new Date("2026-12-06T13:00:00Z");
    const delRes = await handleMeAccountDeleteRequest(
      new NextRequest("http://localhost:3000/api/v1/me/account", {
        method: "DELETE",
        headers: { cookie: `${SESSION_COOKIE_NAME}=${tokenB}` },
      }),
      deps
    );
    assert.equal(delRes.status, 200);
    const afterDelete = await handleMeDataGetRequest(
      new NextRequest("http://localhost:3000/api/v1/me/data", {
        headers: { cookie: `${SESSION_COOKIE_NAME}=${tokenB}` },
      }),
      deps
    );
    assert.equal(afterDelete.status, 401);
  });
});
