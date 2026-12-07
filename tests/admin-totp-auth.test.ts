import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { NextRequest } from "next/server";
import {
  handleAdminTotpLoginRequest,
  handleAuthSessionRequest,
  handleLogoutRequest,
  handleOtpRequest,
  handleOtpVerifyRequest,
  type AuthRouteDeps,
} from "@/lib/api/authRouteHandlers";
import {
  handleAdminOverviewRequest,
  handleAdminStaffEnrollConfirmRequest,
  handleAdminStaffEnrollStartRequest,
} from "@/lib/api/adminRouteHandlers";
import { SESSION_COOKIE_NAME } from "@/lib/auth/session";
import {
  buildTotpOtpAuthUri,
  decryptTotpSecret,
  encryptTotpSecret,
  generateTotpCode,
  generateTotpSecret,
  getAdminTotpEncryptionKey,
  verifyTotpCode,
} from "@/lib/auth/totp";
import {
  generateQrMatrix,
  renderQrSvg,
  renderQrTerminal,
} from "@/lib/auth/qrcode";
import {
  confirmAdminTotpEnrollment,
  startAdminTotpEnrollment,
} from "@/services/auth/adminTotpService";
import type { AdminManagementRepository } from "@/services/admin/adminService";
import { InMemoryAuthRepository } from "./helpers/mockAuthRepository";

const TEST_SESSION_SECRET = "admin-totp-test-session-secret-min-32-chars!!";
const TEST_TOTP_ENC_KEY =
  "0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef";

function extractCookieValue(
  setCookieHeader: string | null,
  cookieName: string
): string | null {
  if (!setCookieHeader) return null;
  const match = setCookieHeader.match(new RegExp(`${cookieName}=([^;]+)`));
  return match?.[1] ?? null;
}

function createAdminTestEnv(initialIso = "2026-12-08T10:00:00Z") {
  const repo = new InMemoryAuthRepository();
  const nowRef = { current: new Date(initialIso) };
  const sentEmails: { email: string; otp: string }[] = [];

  const deps: AuthRouteDeps = {
    repo,
    nodeEnv: "test",
    now: () => nowRef.current,
    sessionSecret: TEST_SESSION_SECRET,
    totpEncryptionKey: TEST_TOTP_ENC_KEY,
    emailProvider: {
      name: "test-email",
      mode: "LIVE",
      async sendOtp(p) {
        sentEmails.push({ email: p.email, otp: p.otp });
        return { provider: "test-email", mode: "LIVE" };
      },
    },
  };

  const stubAdminRepo = {
    async getOverview() {
      return {
        kpis: {
          totalSchemes: 1,
          verified: 1,
          underReview: 0,
          unverified: 0,
          stale: 0,
          openReports: 0,
        },
        wave1States: [],
        openReports: [],
        recentAudit: [],
      };
    },
  } as unknown as AdminManagementRepository;

  return { repo, nowRef, sentEmails, deps, stubAdminRepo };
}

async function enrollAdminInTest(
  params: {
    email: string;
    role: "NATIONAL_LEAD" | "STATE_STEWARD" | "REVIEWER";
    displayName?: string;
  },
  deps: AuthRouteDeps,
  nowRef: { current: Date }
) {
  const started = await startAdminTotpEnrollment(
    {
      email: params.email,
      displayName: params.displayName ?? "Test Admin",
      role: params.role,
      enrolledBy: "TEST_BOOTSTRAP",
    },
    deps
  );

  const firstCode = generateTotpCode(started.manualKey, nowRef.current.getTime());
  const confirmed = await confirmAdminTotpEnrollment(
    {
      userId: started.userId,
      code: firstCode,
    },
    deps
  );

  return {
    userId: started.userId,
    secret: started.manualKey,
    otpauthUri: started.otpauthUri,
    qrSvg: started.qrSvg,
    recoveryCodes: confirmed.recoveryCodes,
  };
}

describe("Admin TOTP Cryptography, AES-256-GCM & QR Code Generation", () => {
  it("encrypts/decrypts secrets bound to userId and verifies RFC 6238 TOTP with drift & replay protection", () => {
    const key = getAdminTotpEncryptionKey(TEST_TOTP_ENC_KEY);
    const secret = generateTotpSecret();
    assert.match(secret, /^[A-Z2-7]{32}$/);

    const userId = "11111111-1111-4111-8111-111111111111";
    const encrypted = encryptTotpSecret({ userId, secret, key });
    assert.equal(encrypted.includes(secret), false);

    const decrypted = decryptTotpSecret({
      userId,
      encryptedSecret: encrypted,
      key,
    });
    assert.equal(decrypted, secret);

    // Wrong userId AAD fails decryption
    assert.throws(() =>
      decryptTotpSecret({
        userId: "22222222-2222-4222-8222-222222222222",
        encryptedSecret: encrypted,
        key,
      })
    );

    // Standard Google Authenticator otpauth URI
    const uri = buildTotpOtpAuthUri({
      email: "lead@kisansetu.org",
      secret,
    });
    assert.ok(uri.startsWith("otpauth://totp/KisanSetu:lead%40kisansetu.org?"));
    assert.ok(uri.includes("issuer=KisanSetu"));
    assert.ok(uri.includes("period=30"));
    assert.ok(uri.includes("digits=6"));

    // QR Code matrix, SVG & Terminal rendering
    const matrix = generateQrMatrix(uri);
    assert.ok(matrix.length >= 29);
    // Top-left 7x7 finder outer corners are dark
    assert.equal(matrix[0]![0], true);
    assert.equal(matrix[0]![6], true);
    assert.equal(matrix[6]![0], true);
    assert.equal(matrix[1]![1], false);

    const svg = renderQrSvg(uri);
    assert.ok(svg.startsWith("<svg "));
    assert.ok(svg.includes('fill="#000000"'));
    const term = renderQrTerminal(uri);
    assert.ok(term.includes("█") || term.includes("▀") || term.includes("▄"));

    // TOTP verification: current step, +/-30s drift, expired (+/-60s), and replay
    const t0 = Date.UTC(2026, 11, 8, 10, 0, 15);
    const codeT0 = generateTotpCode(secret, t0);
    const codePrev30 = generateTotpCode(secret, t0 - 30_000);
    const codeOld60 = generateTotpCode(secret, t0 - 60_000);

    const okCurrent = verifyTotpCode({ secret, code: codeT0, nowMs: t0 });
    assert.equal(okCurrent.valid, true);
    assert.equal(okCurrent.replayed, false);

    const okDrift = verifyTotpCode({ secret, code: codePrev30, nowMs: t0 });
    assert.equal(okDrift.valid, true);

    const expired = verifyTotpCode({ secret, code: codeOld60, nowMs: t0 });
    assert.equal(expired.valid, false);
    assert.equal(expired.replayed, false);

    const replayed = verifyTotpCode({
      secret,
      code: codeT0,
      nowMs: t0,
      lastUsedStep: okCurrent.matchedStep,
    });
    assert.equal(replayed.valid, false);
    assert.equal(replayed.replayed, true);

    // Official RFC 6238 Appendix B SHA-1 test vectors (key = "12345678901234567890")
    const rfcSecretBase32 = "GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ";
    assert.equal(generateTotpCode(rfcSecretBase32, 59 * 1000), "287082");
    assert.equal(
      generateTotpCode(rfcSecretBase32, 1111111109 * 1000),
      "081804"
    );
    assert.equal(
      generateTotpCode(rfcSecretBase32, 1234567890 * 1000),
      "005924"
    );
    assert.equal(
      generateTotpCode(rfcSecretBase32, 2000000000 * 1000),
      "279037"
    );

    // Verify QR format info copies match and pass BCH(15,5) syndrome check
    const size = matrix.length;
    const copy1Coords: [number, number][] = [
      [8, 0], [8, 1], [8, 2], [8, 3], [8, 4], [8, 5], [8, 7], [8, 8],
      [7, 8], [5, 8], [4, 8], [3, 8], [2, 8], [1, 8], [0, 8],
    ];
    const copy2Coords: [number, number][] = [
      [size - 1, 8], [size - 2, 8], [size - 3, 8], [size - 4, 8], [size - 5, 8], [size - 6, 8], [size - 7, 8],
      [8, size - 8], [8, size - 7], [8, size - 6], [8, size - 5], [8, size - 4], [8, size - 3], [8, size - 2], [8, size - 1],
    ];
    let fmt1 = 0;
    let fmt2 = 0;
    for (const [r, c] of copy1Coords) fmt1 = (fmt1 << 1) | (matrix[r]![c]! ? 1 : 0);
    for (const [r, c] of copy2Coords) fmt2 = (fmt2 << 1) | (matrix[r]![c]! ? 1 : 0);
    assert.equal(fmt1, fmt2);
    const unmaskedFmt = fmt1 ^ 0x5412;
    assert.equal((unmaskedFmt >>> 13) & 0b11, 0b00); // ECC Level M
    let bchRem = unmaskedFmt;
    for (let i = 14; i >= 10; i -= 1) {
      if ((bchRem >>> i) & 1) bchRem ^= 0b10100110111 << (i - 10);
    }
    assert.equal(bchRem, 0);
  });
});

describe("Admin TOTP Authentication, Enrollment, Security & Existing Farmer Auth", () => {
  it("authenticates enrolled NATIONAL_LEAD, STATE_STEWARD, and REVIEWER via TOTP and grants admin API access", async () => {
    const { repo, nowRef, deps, stubAdminRepo } = createAdminTestEnv();

    for (const role of ["NATIONAL_LEAD", "STATE_STEWARD", "REVIEWER"] as const) {
      const email = `${role.toLowerCase()}@kisansetu.org`;
      const enrolled = await enrollAdminInTest({ email, role }, deps, nowRef);

      // Encrypted secret stored at rest; never plaintext
      const storedCred = repo.adminTotpCredentials.get(enrolled.userId)!;
      assert.equal(storedCred.totpEnabled, true);
      assert.equal(storedCred.encryptedSecret.includes(enrolled.secret), false);

      // Move forward 30s so enrollment step isn't reused
      nowRef.current = new Date(nowRef.current.getTime() + 30_000);
      const validCode = generateTotpCode(
        enrolled.secret,
        nowRef.current.getTime()
      );

      const loginRes = await handleAdminTotpLoginRequest(
        new NextRequest("http://localhost:3000/api/v1/auth/admin/login", {
          method: "POST",
          body: JSON.stringify({ email, code: validCode }),
        }),
        deps
      );
      assert.equal(loginRes.status, 200);
      const loginJson = await loginRes.json();
      assert.equal(loginJson.authenticated, true);
      assert.equal(loginJson.user.role, role);
      assert.equal(loginJson.user.authMethod, "ADMIN_TOTP");
      assert.equal(loginJson.redirectTo, "/admin");
      assert.equal(JSON.stringify(loginJson).includes(enrolled.secret), false);

      const cookie = extractCookieValue(
        loginRes.headers.get("set-cookie"),
        SESSION_COOKIE_NAME
      )!;
      assert.ok(cookie);
      assert.ok(loginRes.headers.get("set-cookie")?.includes("HttpOnly"));

      // Session endpoint reflects ADMIN_TOTP and never leaks secrets
      const sessRes = await handleAuthSessionRequest(
        new NextRequest("http://localhost:3000/api/v1/auth/session", {
          headers: { cookie: `${SESSION_COOKIE_NAME}=${cookie}` },
        }),
        deps
      );
      const sessJson = await sessRes.json();
      assert.equal(sessJson.authenticated, true);
      assert.equal(sessJson.user.authMethod, "ADMIN_TOTP");
      assert.equal(JSON.stringify(sessJson).includes(enrolled.secret), false);

      // Can access admin APIs
      const adminRes = await handleAdminOverviewRequest(
        new NextRequest("http://localhost:3000/api/v1/admin/overview", {
          headers: { cookie: `${SESSION_COOKIE_NAME}=${cookie}` },
        }),
        stubAdminRepo,
        { authDeps: deps }
      );
      assert.equal(adminRes.status, 200);
    }
  });

  it("rejects incorrect TOTP, expired TOTP, replayed TOTP in same window, and locks after repeated failures", async () => {
    const { nowRef, deps } = createAdminTestEnv("2026-12-08T10:00:15Z");
    const enrolled = await enrollAdminInTest(
      { email: "lead@kisansetu.org", role: "NATIONAL_LEAD" },
      deps,
      nowRef
    );

    // Move to next 30s window
    nowRef.current = new Date("2026-12-08T10:00:45Z");
    const currentCode = generateTotpCode(
      enrolled.secret,
      nowRef.current.getTime()
    );
    const wrongCode = currentCode === "123456" ? "654321" : "123456";

    // Incorrect TOTP -> 401
    const badRes = await handleAdminTotpLoginRequest(
      new NextRequest("http://localhost:3000/api/v1/auth/admin/login", {
        method: "POST",
        body: JSON.stringify({ email: "lead@kisansetu.org", code: wrongCode }),
      }),
      deps
    );
    assert.equal(badRes.status, 401);
    assert.equal((await badRes.json()).error.code, "TOTP_INVALID");

    // Expired TOTP (-90s) -> 401
    const expiredCode = generateTotpCode(
      enrolled.secret,
      nowRef.current.getTime() - 90_000
    );
    const expRes = await handleAdminTotpLoginRequest(
      new NextRequest("http://localhost:3000/api/v1/auth/admin/login", {
        method: "POST",
        body: JSON.stringify({
          email: "lead@kisansetu.org",
          code: expiredCode,
        }),
      }),
      deps
    );
    assert.equal(expRes.status, 401);

    // Valid TOTP succeeds
    const okRes = await handleAdminTotpLoginRequest(
      new NextRequest("http://localhost:3000/api/v1/auth/admin/login", {
        method: "POST",
        body: JSON.stringify({
          email: "lead@kisansetu.org",
          code: currentCode,
        }),
      }),
      deps
    );
    assert.equal(okRes.status, 200);

    // Replay of SAME TOTP code in the same 30s window is blocked
    const replayRes = await handleAdminTotpLoginRequest(
      new NextRequest("http://localhost:3000/api/v1/auth/admin/login", {
        method: "POST",
        body: JSON.stringify({
          email: "lead@kisansetu.org",
          code: currentCode,
        }),
      }),
      deps
    );
    assert.equal(replayRes.status, 401);
    assert.equal((await replayRes.json()).error.code, "TOTP_REPLAYED");

    // 5 consecutive wrong attempts on a fresh window trigger temporary account lockout (429 ADMIN_ACCOUNT_LOCKED)
    nowRef.current = new Date("2026-12-08T10:20:45Z");
    const nextValidCode = generateTotpCode(
      enrolled.secret,
      nowRef.current.getTime()
    );
    const anotherWrong = nextValidCode === "000000" ? "111111" : "000000";

    for (let i = 1; i <= 4; i += 1) {
      const r = await handleAdminTotpLoginRequest(
        new NextRequest("http://localhost:3000/api/v1/auth/admin/login", {
          method: "POST",
          headers: { "x-forwarded-for": `198.51.100.${i}` },
          body: JSON.stringify({
            email: "lead@kisansetu.org",
            code: anotherWrong,
          }),
        }),
        deps
      );
      assert.equal(r.status, 401);
    }

    const fifthLockRes = await handleAdminTotpLoginRequest(
      new NextRequest("http://localhost:3000/api/v1/auth/admin/login", {
        method: "POST",
        headers: { "x-forwarded-for": "198.51.100.5" },
        body: JSON.stringify({
          email: "lead@kisansetu.org",
          code: anotherWrong,
        }),
      }),
      deps
    );
    assert.equal(fifthLockRes.status, 429);
    assert.equal((await fifthLockRes.json()).error.code, "ADMIN_ACCOUNT_LOCKED");

    // Even valid code is denied while locked
    const lockedValidRes = await handleAdminTotpLoginRequest(
      new NextRequest("http://localhost:3000/api/v1/auth/admin/login", {
        method: "POST",
        headers: { "x-forwarded-for": "198.51.100.6" },
        body: JSON.stringify({
          email: "lead@kisansetu.org",
          code: nextValidCode,
        }),
      }),
      deps
    );
    assert.equal(lockedValidRes.status, 429);

    // Rate limit (ADMIN_LOGIN_EMAIL_LIMIT = 8) blocks excessive attempts even across separate bursts
    for (let i = 7; i <= 8; i += 1) {
      await handleAdminTotpLoginRequest(
        new NextRequest("http://localhost:3000/api/v1/auth/admin/login", {
          method: "POST",
          headers: { "x-forwarded-for": `198.51.100.${i}` },
          body: JSON.stringify({
            email: "lead@kisansetu.org",
            code: anotherWrong,
          }),
        }),
        deps
      );
    }
    const emailRateLimitedRes = await handleAdminTotpLoginRequest(
      new NextRequest("http://localhost:3000/api/v1/auth/admin/login", {
        method: "POST",
        headers: { "x-forwarded-for": "198.51.100.9" },
        body: JSON.stringify({
          email: "lead@kisansetu.org",
          code: nextValidCode,
        }),
      }),
      deps
    );
    assert.equal(emailRateLimitedRes.status, 429);
    assert.equal(
      (await emailRateLimitedRes.json()).error.code,
      "RATE_LIMIT_EXCEEDED"
    );
  });

  it("denies ordinary FARMER, unenrolled admin, disabled admin, and unauthorized admin API calls", async () => {
    const { repo, nowRef, sentEmails, deps, stubAdminRepo } =
      createAdminTestEnv();

    // 1. Ordinary farmer signs in via Email OTP -> role is FARMER
    await handleOtpRequest(
      new NextRequest("http://localhost:3000/api/v1/auth/otp/request", {
        method: "POST",
        body: JSON.stringify({ channel: "EMAIL", email: "farmer@example.com" }),
      }),
      deps
    );
    const farmerVerify = await handleOtpVerifyRequest(
      new NextRequest("http://localhost:3000/api/v1/auth/otp/verify", {
        method: "POST",
        body: JSON.stringify({
          channel: "EMAIL",
          email: "farmer@example.com",
          otp: sentEmails[0]!.otp,
        }),
      }),
      deps
    );
    assert.equal(farmerVerify.status, 200);
    const farmerJson = await farmerVerify.json();
    assert.equal(farmerJson.user.role, "FARMER");
    const farmerCookie = extractCookieValue(
      farmerVerify.headers.get("set-cookie"),
      SESSION_COOKIE_NAME
    )!;

    // Farmer attempting admin TOTP login -> 403 FORBIDDEN
    const farmerAdminLogin = await handleAdminTotpLoginRequest(
      new NextRequest("http://localhost:3000/api/v1/auth/admin/login", {
        method: "POST",
        body: JSON.stringify({ email: "farmer@example.com", code: "123456" }),
      }),
      deps
    );
    assert.equal(farmerAdminLogin.status, 403);
    assert.equal((await farmerAdminLogin.json()).error.code, "FORBIDDEN");

    // Farmer attempting admin API -> 403 FORBIDDEN
    const farmerApiRes = await handleAdminOverviewRequest(
      new NextRequest("http://localhost:3000/api/v1/admin/overview", {
        headers: { cookie: `${SESSION_COOKIE_NAME}=${farmerCookie}` },
      }),
      stubAdminRepo,
      { authDeps: deps }
    );
    assert.equal(farmerApiRes.status, 403);

    // Farmer attempting admin enrollment endpoint -> 403 FORBIDDEN
    const farmerEnrollRes = await handleAdminStaffEnrollStartRequest(
      new NextRequest("http://localhost:3000/api/v1/admin/staff/enroll", {
        method: "POST",
        headers: { cookie: `${SESSION_COOKIE_NAME}=${farmerCookie}` },
        body: JSON.stringify({
          email: "attacker@example.com",
          role: "NATIONAL_LEAD",
        }),
      }),
      { authDeps: deps }
    );
    assert.equal(farmerEnrollRes.status, 403);

    // 2. Unenrolled admin (started enrollment, NOT confirmed) -> 403 ADMIN_TOTP_NOT_ENROLLED
    await startAdminTotpEnrollment(
      {
        email: "unenrolled@kisansetu.org",
        role: "STATE_STEWARD",
        enrolledBy: "TEST_BOOTSTRAP",
      },
      deps
    );
    const unenrolledRes = await handleAdminTotpLoginRequest(
      new NextRequest("http://localhost:3000/api/v1/auth/admin/login", {
        method: "POST",
        body: JSON.stringify({
          email: "unenrolled@kisansetu.org",
          code: "123456",
        }),
      }),
      deps
    );
    assert.equal(unenrolledRes.status, 403);
    assert.equal(
      (await unenrolledRes.json()).error.code,
      "ADMIN_TOTP_NOT_ENROLLED"
    );

    // 3. Disabled administrator -> denied on login AND existing session rejected
    const enrolled = await enrollAdminInTest(
      { email: "steward@kisansetu.org", role: "STATE_STEWARD" },
      deps,
      nowRef
    );
    nowRef.current = new Date(nowRef.current.getTime() + 30_000);
    const loginRes = await handleAdminTotpLoginRequest(
      new NextRequest("http://localhost:3000/api/v1/auth/admin/login", {
        method: "POST",
        body: JSON.stringify({
          email: "steward@kisansetu.org",
          code: generateTotpCode(enrolled.secret, nowRef.current.getTime()),
        }),
      }),
      deps
    );
    assert.equal(loginRes.status, 200);
    const stewardCookie = extractCookieValue(
      loginRes.headers.get("set-cookie"),
      SESSION_COOKIE_NAME
    )!;

    // Disable administrator account
    const userRec = repo.users.get(enrolled.userId)!;
    userRec.isActive = false;

    // Existing session now rejected (401)
    const disabledSessionApi = await handleAdminOverviewRequest(
      new NextRequest("http://localhost:3000/api/v1/admin/overview", {
        headers: { cookie: `${SESSION_COOKIE_NAME}=${stewardCookie}` },
      }),
      stubAdminRepo,
      { authDeps: deps }
    );
    assert.equal(disabledSessionApi.status, 401);

    // Login while disabled -> 403 ACCOUNT_DISABLED
    nowRef.current = new Date(nowRef.current.getTime() + 30_000);
    const disabledLoginRes = await handleAdminTotpLoginRequest(
      new NextRequest("http://localhost:3000/api/v1/auth/admin/login", {
        method: "POST",
        body: JSON.stringify({
          email: "steward@kisansetu.org",
          code: generateTotpCode(enrolled.secret, nowRef.current.getTime()),
        }),
      }),
      deps
    );
    assert.equal(disabledLoginRes.status, 403);
    assert.equal(
      (await disabledLoginRes.json()).error.code,
      "ACCOUNT_DISABLED"
    );

    // 4. Enrolled admin logging in via Email OTP (non-TOTP) cannot bypass TOTP for admin APIs
    const enrolledReviewer = await enrollAdminInTest(
      { email: "reviewer@kisansetu.org", role: "REVIEWER" },
      deps,
      nowRef
    );
    await handleOtpRequest(
      new NextRequest("http://localhost:3000/api/v1/auth/otp/request", {
        method: "POST",
        body: JSON.stringify({
          channel: "EMAIL",
          email: "reviewer@kisansetu.org",
        }),
      }),
      deps
    );
    const otpBypassAttempt = await handleOtpVerifyRequest(
      new NextRequest("http://localhost:3000/api/v1/auth/otp/verify", {
        method: "POST",
        body: JSON.stringify({
          channel: "EMAIL",
          email: "reviewer@kisansetu.org",
          otp: sentEmails[1]!.otp,
        }),
      }),
      deps
    );
    const otpCookie = extractCookieValue(
      otpBypassAttempt.headers.get("set-cookie"),
      SESSION_COOKIE_NAME
    )!;
    const bypassAdminApi = await handleAdminOverviewRequest(
      new NextRequest("http://localhost:3000/api/v1/admin/overview", {
        headers: { cookie: `${SESSION_COOKIE_NAME}=${otpCookie}` },
      }),
      stubAdminRepo,
      { authDeps: deps }
    );
    assert.equal(bypassAdminApi.status, 403);
    assert.equal(
      (await bypassAdminApi.json()).error.code,
      "ADMIN_TOTP_REQUIRED"
    );
    assert.ok(enrolledReviewer.userId);
  });

  it("supports hashed one-time recovery codes and rejects reuse; restricts authenticated enrollment to NATIONAL_LEAD", async () => {
    const { repo, nowRef, deps } = createAdminTestEnv();

    const lead = await enrollAdminInTest(
      { email: "lead@kisansetu.org", role: "NATIONAL_LEAD" },
      deps,
      nowRef
    );

    // Stored recovery codes are hashed, never plaintext
    assert.equal(repo.adminRecoveryCodes.length, 8);
    for (const rc of lead.recoveryCodes) {
      assert.equal(
        repo.adminRecoveryCodes.some((stored) => stored.codeHash === rc),
        false
      );
    }

    // Use first recovery code to authenticate
    const recLogin1 = await handleAdminTotpLoginRequest(
      new NextRequest("http://localhost:3000/api/v1/auth/admin/login", {
        method: "POST",
        body: JSON.stringify({
          email: "lead@kisansetu.org",
          code: lead.recoveryCodes[0]!,
          isRecoveryCode: true,
        }),
      }),
      deps
    );
    assert.equal(recLogin1.status, 200);
    const recJson1 = await recLogin1.json();
    assert.equal(recJson1.usedRecoveryCode, true);
    assert.equal(recJson1.remainingRecoveryCodes, 7);
    const leadCookie = extractCookieValue(
      recLogin1.headers.get("set-cookie"),
      SESSION_COOKIE_NAME
    )!;

    // Reusing the SAME recovery code fails
    const recReuse = await handleAdminTotpLoginRequest(
      new NextRequest("http://localhost:3000/api/v1/auth/admin/login", {
        method: "POST",
        body: JSON.stringify({
          email: "lead@kisansetu.org",
          code: lead.recoveryCodes[0]!,
          isRecoveryCode: true,
        }),
      }),
      deps
    );
    assert.equal(recReuse.status, 401);
    assert.equal((await recReuse.json()).error.code, "RECOVERY_CODE_INVALID");

    // Authenticated NATIONAL_LEAD enrolls a REVIEWER via API -> QR returned, requires first TOTP code
    const startRes = await handleAdminStaffEnrollStartRequest(
      new NextRequest("http://localhost:3000/api/v1/admin/staff/enroll", {
        method: "POST",
        headers: { cookie: `${SESSION_COOKIE_NAME}=${leadCookie}` },
        body: JSON.stringify({
          email: "newreviewer@kisansetu.org",
          displayName: "New Reviewer",
          role: "REVIEWER",
        }),
      }),
      { authDeps: deps }
    );
    assert.equal(startRes.status, 201);
    const startJson = await startRes.json();
    assert.ok(startJson.qrSvg.startsWith("<svg "));
    assert.ok(startJson.manualKey);

    const confirmRes = await handleAdminStaffEnrollConfirmRequest(
      new NextRequest(
        "http://localhost:3000/api/v1/admin/staff/enroll/confirm",
        {
          method: "POST",
          headers: { cookie: `${SESSION_COOKIE_NAME}=${leadCookie}` },
          body: JSON.stringify({
            userId: startJson.userId,
            code: generateTotpCode(
              startJson.manualKey,
              nowRef.current.getTime()
            ),
          }),
        }
      ),
      { authDeps: deps }
    );
    assert.equal(confirmRes.status, 200);
    const confirmJson = await confirmRes.json();
    assert.equal(confirmJson.totpEnabled, true);
    assert.equal(confirmJson.recoveryCodes.length, 8);

    // New REVIEWER logs in with TOTP, then tries to enroll another admin -> 403 FORBIDDEN
    nowRef.current = new Date(nowRef.current.getTime() + 30_000);
    const revLogin = await handleAdminTotpLoginRequest(
      new NextRequest("http://localhost:3000/api/v1/auth/admin/login", {
        method: "POST",
        body: JSON.stringify({
          email: "newreviewer@kisansetu.org",
          code: generateTotpCode(
            startJson.manualKey,
            nowRef.current.getTime()
          ),
        }),
      }),
      deps
    );
    assert.equal(revLogin.status, 200);
    const revCookie = extractCookieValue(
      revLogin.headers.get("set-cookie"),
      SESSION_COOKIE_NAME
    )!;

    const revEnrollAttempt = await handleAdminStaffEnrollStartRequest(
      new NextRequest("http://localhost:3000/api/v1/admin/staff/enroll", {
        method: "POST",
        headers: { cookie: `${SESSION_COOKIE_NAME}=${revCookie}` },
        body: JSON.stringify({
          email: "rogue@kisansetu.org",
          role: "NATIONAL_LEAD",
        }),
      }),
      { authDeps: deps }
    );
    assert.equal(revEnrollAttempt.status, 403);
  });

  it("blocks simultaneous login replay, invalidates admin session on logout, and fails closed in production", async () => {
    const { nowRef, sentEmails, deps, stubAdminRepo } = createAdminTestEnv();
    const enrolled = await enrollAdminInTest(
      { email: "concurrent@kisansetu.org", role: "NATIONAL_LEAD" },
      deps,
      nowRef
    );

    // Simultaneous login requests with the exact same TOTP code: only 1 succeeds
    nowRef.current = new Date(nowRef.current.getTime() + 30_000);
    const code = generateTotpCode(enrolled.secret, nowRef.current.getTime());
    const [r1, r2] = await Promise.all([
      handleAdminTotpLoginRequest(
        new NextRequest("http://localhost:3000/api/v1/auth/admin/login", {
          method: "POST",
          body: JSON.stringify({ email: "concurrent@kisansetu.org", code }),
        }),
        deps
      ),
      handleAdminTotpLoginRequest(
        new NextRequest("http://localhost:3000/api/v1/auth/admin/login", {
          method: "POST",
          body: JSON.stringify({ email: "concurrent@kisansetu.org", code }),
        }),
        deps
      ),
    ]);
    const statuses = [r1.status, r2.status].sort();
    assert.deepEqual(statuses, [200, 401]);

    const okRes = r1.status === 200 ? r1 : r2;
    const adminCookie = extractCookieValue(
      okRes.headers.get("set-cookie"),
      SESSION_COOKIE_NAME
    )!;

    // Logout revokes the admin session -> subsequent admin API call returns 401
    const logoutRes = await handleLogoutRequest(
      new NextRequest("http://localhost:3000/api/v1/auth/logout", {
        method: "POST",
        headers: { cookie: `${SESSION_COOKIE_NAME}=${adminCookie}` },
      }),
      deps
    );
    assert.equal(logoutRes.status, 200);

    const afterLogoutAdmin = await handleAdminOverviewRequest(
      new NextRequest("http://localhost:3000/api/v1/admin/overview", {
        headers: { cookie: `${SESSION_COOKIE_NAME}=${adminCookie}` },
      }),
      stubAdminRepo,
      { authDeps: deps }
    );
    assert.equal(afterLogoutAdmin.status, 401);

    // Production mode blocks non-TOTP session even for unenrolled staff & fails closed if encryption key missing
    const prodDeps: AuthRouteDeps = { ...deps, nodeEnv: "production" };
    await deps.repo!.createStaffUser({
      email: "unenrolled-prod@kisansetu.org",
      role: "REVIEWER",
      now: nowRef.current,
    });
    await handleOtpRequest(
      new NextRequest("http://localhost:3000/api/v1/auth/otp/request", {
        method: "POST",
        body: JSON.stringify({
          channel: "EMAIL",
          email: "unenrolled-prod@kisansetu.org",
        }),
      }),
      prodDeps
    );
    const otpSessionRes = await handleOtpVerifyRequest(
      new NextRequest("http://localhost:3000/api/v1/auth/otp/verify", {
        method: "POST",
        body: JSON.stringify({
          channel: "EMAIL",
          email: "unenrolled-prod@kisansetu.org",
          otp: sentEmails[0]!.otp,
        }),
      }),
      prodDeps
    );
    const otpCookie = extractCookieValue(
      otpSessionRes.headers.get("set-cookie"),
      SESSION_COOKIE_NAME
    )!;
    const prodBypassRes = await handleAdminOverviewRequest(
      new NextRequest("http://localhost:3000/api/v1/admin/overview", {
        headers: { cookie: `${SESSION_COOKIE_NAME}=${otpCookie}` },
      }),
      stubAdminRepo,
      { authDeps: prodDeps, nodeEnv: "production" }
    );
    assert.equal(prodBypassRes.status, 403);
    assert.equal(
      (await prodBypassRes.json()).error.code,
      "ADMIN_TOTP_REQUIRED"
    );

    // Missing ADMIN_TOTP_ENCRYPTION_KEY fails closed with sanitized 503 AUTH_NOT_CONFIGURED
    const noKeyDeps: AuthRouteDeps = {
      ...deps,
      totpEncryptionKey: "",
    };
    const origKey = process.env.ADMIN_TOTP_ENCRYPTION_KEY;
    delete process.env.ADMIN_TOTP_ENCRYPTION_KEY;
    try {
      const noKeyRes = await handleAdminTotpLoginRequest(
        new NextRequest("http://localhost:3000/api/v1/auth/admin/login", {
          method: "POST",
          body: JSON.stringify({ email: "concurrent@kisansetu.org", code }),
        }),
        noKeyDeps
      );
      assert.equal(noKeyRes.status, 503);
      assert.equal((await noKeyRes.json()).error.code, "AUTH_NOT_CONFIGURED");
    } finally {
      if (origKey !== undefined) process.env.ADMIN_TOTP_ENCRYPTION_KEY = origKey;
    }
  });
});
