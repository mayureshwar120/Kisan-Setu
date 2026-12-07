"use client";

import React, { Suspense, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import {
  AlertCircle,
  ArrowLeft,
  CheckCircle2,
  KeyRound,
  Lock,
  Mail,
  Phone,
  RefreshCw,
  ShieldCheck,
  UserCheck,
} from "lucide-react";
import { authClient } from "@/lib/api/authClient";
import { ApiClientError } from "@/lib/api/kisansetuApi";
import { SUPPORTED_COUNTRY_CODES } from "@/lib/auth/constants";
import { useAppStore } from "@/lib/store/useAppStore";
import { Button, Card, Input, SelectNative } from "@/components/ui/primitives";

type LoginTab = "MOBILE" | "EMAIL";

const OAUTH_ERROR_MESSAGES: Record<string, string> = {
  GOOGLE_OAUTH_NOT_CONFIGURED:
    "Google Sign-In is not configured on this server yet. You can use Email or Mobile OTP, or continue as Guest.",
  AUTH_NOT_CONFIGURED:
    "Authentication is not configured on this server yet (session secret missing). You can continue as Guest.",
  DATABASE_UNAVAILABLE:
    "Sign-In is unavailable because the PostgreSQL database is not connected. You can continue as Guest.",
  GOOGLE_OAUTH_CANCELLED: "Google Sign-In was cancelled.",
  GOOGLE_OAUTH_STATE_INVALID:
    "Your Google Sign-In session expired. Please try again.",
  UNVERIFIED_GOOGLE_EMAIL:
    "Your Google account email is not verified. Please verify it with Google first.",
  GOOGLE_OAUTH_FAILED: "Unable to complete Google Sign-In. Please try again.",
};

function GoogleIcon() {
  return (
    <svg className="w-5 h-5 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
      <path
        fill="#4285F4"
        d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17Z"
      />
      <path
        fill="#34A853"
        d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.14C3.26 21.3 7.31 24 12 24Z"
      />
      <path
        fill="#FBBC05"
        d="M5.28 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.99-3.14Z"
      />
      <path
        fill="#EA4335"
        d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.99 3.14c.95-2.85 3.6-4.96 6.72-4.96Z"
      />
    </svg>
  );
}

function LoginPageContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const rawNext = searchParams.get("next");
  const safeNext =
    rawNext && rawNext.startsWith("/") && !rawNext.startsWith("//")
      ? rawNext
      : "/me";
  const adminRedirectTarget = safeNext.startsWith("/admin") ? safeNext : "/admin";
  const authErrorParam = searchParams.get("authError");
  const initialAdminMode = searchParams.get("admin") === "1";

  const isAuthenticated = useAppStore((s) => s.isAuthenticated);
  const authLoading = useAppStore((s) => s.authLoading);
  const authUser = useAppStore((s) => s.authUser);
  const authProviders = useAppStore((s) => s.authProviders);
  const backendDatabaseStatus = useAppStore((s) => s.backendDatabaseStatus);
  const hydrateFromServer = useAppStore((s) => s.hydrateFromServer);
  const pushToast = useAppStore((s) => s.pushToast);

  const [adminMode, setAdminMode] = useState(initialAdminMode);
  const [adminEmail, setAdminEmail] = useState("");
  const [adminCode, setAdminCode] = useState("");
  const [useRecoveryCode, setUseRecoveryCode] = useState(false);

  const [tab, setTab] = useState<LoginTab>("MOBILE");
  const [countryCode, setCountryCode] = useState("+91");
  const [phone, setPhone] = useState("");
  const [email, setEmail] = useState("");

  const [otpStep, setOtpStep] = useState(false);
  const [otp, setOtp] = useState("");
  const [maskedTarget, setMaskedTarget] = useState("");
  const [countdown, setCountdown] = useState(0);
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(
    authErrorParam
      ? OAUTH_ERROR_MESSAGES[authErrorParam] ?? "Sign-in could not be completed."
      : null
  );
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const [devMockInfo, setDevMockInfo] = useState<{
    otp?: string;
    channel: "EMAIL" | "SMS";
  } | null>(null);

  useEffect(() => {
    if (countdown <= 0) return;
    const timer = setInterval(() => {
      setCountdown((prev) => (prev > 0 ? prev - 1 : 0));
    }, 1000);
    return () => clearInterval(timer);
  }, [countdown]);

  const handleRequestOtp = async (e?: React.FormEvent) => {
    e?.preventDefault();
    setErrorMsg(null);
    setSuccessMsg(null);
    setDevMockInfo(null);
    setSubmitting(true);

    try {
      const channel = tab === "MOBILE" ? "SMS" : "EMAIL";
      const res = await authClient.requestOtp({
        channel,
        purpose: "LOGIN",
        ...(channel === "SMS" ? { phone, countryCode } : { email }),
      });

      setMaskedTarget(res.maskedTarget);
      setOtpStep(true);
      setOtp("");
      setCountdown(res.resendCooldownSeconds);
      setSuccessMsg(
        res.deliveryMode === "DEV_MOCK"
          ? `Development mock OTP generated for ${res.maskedTarget}.`
          : `6-digit verification code sent to ${res.maskedTarget}.`
      );
      if (res.deliveryMode === "DEV_MOCK" && res.devMockOtp) {
        setDevMockInfo({ otp: res.devMockOtp, channel });
      }
    } catch (err) {
      if (err instanceof ApiClientError) {
        setErrorMsg(err.message);
        const details = err.details as { retryAfterSeconds?: number } | undefined;
        if (err.code === "OTP_RESEND_COOLDOWN" && details?.retryAfterSeconds) {
          setCountdown(details.retryAfterSeconds);
        }
      } else {
        setErrorMsg("Unable to send verification code. Please try again.");
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handleVerifyOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setSuccessMsg(null);
    setSubmitting(true);

    try {
      const channel = tab === "MOBILE" ? "SMS" : "EMAIL";
      await authClient.verifyOtp({
        channel,
        purpose: "LOGIN",
        ...(channel === "SMS" ? { phone, countryCode } : { email }),
        otp,
      });

      const [session, meData] = await Promise.all([
        authClient.getSession(),
        authClient.getMyData().catch(() => null),
      ]);
      hydrateFromServer(
        meData?.user ?? session.user,
        session.providers,
        meData?.data ?? null
      );

      pushToast({
        title: "Signed in to KisanSetu",
        description: "Your saved schemes and personal data are now synced.",
        variant: "success",
      });
      router.push(safeNext);
    } catch (err) {
      if (err instanceof ApiClientError) {
        setErrorMsg(err.message);
      } else {
        setErrorMsg("Verification failed. Please check the code and try again.");
      }
    } finally {
      setSubmitting(false);
    }
  };

  const resetToIdentifierInput = () => {
    setOtpStep(false);
    setOtp("");
    setErrorMsg(null);
    setSuccessMsg(null);
    setDevMockInfo(null);
  };

  const handleAdminLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setSuccessMsg(null);
    setSubmitting(true);

    try {
      const res = await authClient.adminTotpLogin({
        email: adminEmail,
        code: adminCode,
        isRecoveryCode: useRecoveryCode,
      });

      const [session, meData] = await Promise.all([
        authClient.getSession(),
        authClient.getMyData().catch(() => null),
      ]);
      hydrateFromServer(
        meData?.user ?? session.user ?? res.user,
        session.providers,
        meData?.data ?? null
      );

      pushToast({
        title: "Administrator access granted",
        description: res.usedRecoveryCode
          ? `Signed in with a one-time recovery code (${res.remainingRecoveryCodes ?? 0} remaining).`
          : "Signed in via Google Authenticator.",
        variant: "success",
      });
      router.push(adminRedirectTarget);
    } catch (err) {
      if (err instanceof ApiClientError) {
        setErrorMsg(err.message);
      } else {
        setErrorMsg("Administrator sign-in failed. Please verify your email and code.");
      }
    } finally {
      setSubmitting(false);
    }
  };

  const dbUnavailable =
    backendDatabaseStatus === "NOT_CONFIGURED" ||
    backendDatabaseStatus === "UNAVAILABLE" ||
    authProviders?.databaseConfigured === false;
  const sessionSecretMissing = authProviders?.sessionSecretConfigured === false;
  const authSystemUnavailable = !authLoading && (dbUnavailable || sessionSecretMissing);
  const adminTotpMissing = authProviders?.adminTotpConfigured === false;
  const googleConfigured =
    !authSystemUnavailable && (authProviders?.googleConfigured ?? false);
  const smsConfigured =
    !authSystemUnavailable && (authProviders?.smsConfigured ?? true);
  const emailConfigured =
    !authSystemUnavailable && (authProviders?.emailConfigured ?? true);

  if (isAuthenticated && !adminMode) {
    const isAdminSession = authUser?.authMethod === "ADMIN_TOTP";
    return (
      <div className="max-w-lg mx-auto px-4 py-12">
        <Card className="p-6 sm:p-8 space-y-5 text-center">
          <div className="w-12 h-12 rounded-full bg-brand-teal-soft text-brand-teal flex items-center justify-center mx-auto">
            <UserCheck className="w-6 h-6" />
          </div>
          <h1 className="text-2xl font-extrabold text-ink">
            You are already signed in
          </h1>
          <p className="text-sm text-ink-muted">
            Your saved schemes, applications, and preferences are active on this device.
          </p>
          <div className="flex flex-col sm:flex-row gap-3 justify-center">
            {isAdminSession ? (
              <Button variant="primary" onClick={() => router.push("/admin")}>
                Open Admin Dashboard
              </Button>
            ) : (
              <Button variant="primary" onClick={() => router.push("/me")}>
                Open My Account
              </Button>
            )}
            <Button variant="outline" onClick={() => router.push("/schemes")}>
              Browse Schemes
            </Button>
          </div>
          {!isAdminSession && (
            <div className="pt-3 border-t border-surface-border">
              <button
                type="button"
                onClick={() => {
                  setAdminMode(true);
                  setErrorMsg(null);
                  setSuccessMsg(null);
                }}
                className="text-xs text-ink-subtle hover:text-ink underline cursor-pointer"
              >
                Admin Access
              </button>
            </div>
          )}
        </Card>
      </div>
    );
  }

  return (
    <div className="max-w-lg mx-auto px-4 py-8 sm:py-12 space-y-5">
      <Card className="p-6 sm:p-8 space-y-6">
        <div className="space-y-1.5">
          <h1 className="text-2xl font-extrabold text-ink">
            Sign in to KisanSetu
          </h1>
          <p className="text-sm text-ink-muted">
            Optional account to save schemes, eligibility history, and applications across devices. No passwords required.
          </p>
        </div>

        <div className="p-3 rounded-input bg-surface-sand text-xs text-ink-muted flex items-start gap-2">
          <Lock className="w-4 h-4 text-brand-teal shrink-0 mt-0.5" />
          <span>
            We never ask for Aadhaar numbers, bank passwords, or government portal OTPs.
          </span>
        </div>

        {authSystemUnavailable && (
          <div
            role="status"
            className="p-4 rounded-input bg-surface-sand border border-surface-border text-xs sm:text-sm text-ink space-y-1"
          >
            <p className="font-bold">
              Account Sign-In Not Enabled in This Preview
            </p>
            <p className="text-ink-muted">
              Personal accounts and cloud sync will activate once backend database and authentication services are connected. You can browse schemes, check eligibility, and prepare checklists as a Guest without an account.
            </p>
          </div>
        )}

        {errorMsg && (
          <div
            role="alert"
            className="p-3.5 rounded-input bg-brand-terracotta-soft border border-brand-terracotta/40 text-sm text-brand-terracotta flex items-start gap-2"
          >
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{errorMsg}</span>
          </div>
        )}

        {successMsg && (
          <div
            role="status"
            className="p-3.5 rounded-input bg-trust-verified-bg border border-trust-verified-border text-sm text-trust-verified-fg flex items-start gap-2"
          >
            <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{successMsg}</span>
          </div>
        )}

        {devMockInfo?.otp && (
          <div
            role="status"
            className="p-3.5 rounded-input bg-brand-turmeric-soft border border-brand-turmeric text-xs sm:text-sm text-ink space-y-1"
          >
            <p className="font-bold">
              Development Mock Mode (Not real {devMockInfo.channel === "SMS" ? "SMS" : "Email"} delivery)
            </p>
            <p>
              Use development verification code:{" "}
              <code className="font-mono font-extrabold px-1.5 py-0.5 rounded bg-surface-white border border-surface-border">
                {devMockInfo.otp}
              </code>
            </p>
          </div>
        )}

        {adminMode ? (
          <form onSubmit={handleAdminLogin} className="space-y-4">
            <div className="flex items-center justify-between gap-2">
              <button
                type="button"
                onClick={() => {
                  setAdminMode(false);
                  setAdminCode("");
                  setUseRecoveryCode(false);
                  setErrorMsg(null);
                  setSuccessMsg(null);
                }}
                className="inline-flex items-center gap-1.5 text-xs font-bold text-brand-teal hover:underline cursor-pointer"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                <span>Back to Farmer Sign-In</span>
              </button>
              <span className="inline-flex items-center gap-1 text-xs font-semibold text-ink-muted">
                <KeyRound className="w-3.5 h-3.5 text-brand-teal" />
                Google Authenticator
              </span>
            </div>

            <div className="p-3 rounded-input bg-surface-sand border border-surface-border text-xs text-ink-muted">
              Restricted to enrolled KisanSetu administrators (National Lead, State Steward, Reviewer).
            </div>

            {!authLoading && !authSystemUnavailable && adminTotpMissing && (
              <p className="text-xs text-brand-terracotta font-medium">
                Admin TOTP encryption key is not configured on this server.
              </p>
            )}

            <div>
              <label
                htmlFor="admin-email"
                className="block text-sm font-bold mb-1.5 text-ink"
              >
                Registered Admin Email
              </label>
              <Input
                id="admin-email"
                type="email"
                autoComplete="username"
                required
                value={adminEmail}
                onChange={(e) => setAdminEmail(e.target.value)}
                placeholder="admin@kisansetu.org"
              />
            </div>

            <div>
              <label
                htmlFor="admin-totp-code"
                className="block text-sm font-bold mb-1.5 text-ink"
              >
                {useRecoveryCode ? "One-Time Recovery Code" : "6-digit Authenticator Code"}
              </label>
              <Input
                id="admin-totp-code"
                type="text"
                inputMode={useRecoveryCode ? "text" : "numeric"}
                autoComplete="one-time-code"
                maxLength={useRecoveryCode ? 20 : 6}
                pattern={useRecoveryCode ? undefined : "\\d{6}"}
                required
                value={adminCode}
                onChange={(e) => {
                  const val = e.target.value;
                  setAdminCode(
                    useRecoveryCode
                      ? val.toUpperCase().slice(0, 20)
                      : val.replace(/\D/g, "").slice(0, 6)
                  );
                }}
                placeholder={useRecoveryCode ? "XXXXX-XXXXX" : "6-digit code"}
                className="text-center tracking-[0.25em] font-mono text-lg font-bold"
              />
            </div>

            <Button
              type="submit"
              variant="primary"
              className="w-full"
              disabled={
                submitting ||
                authSystemUnavailable ||
                adminTotpMissing ||
                !adminEmail.trim() ||
                (!useRecoveryCode && adminCode.length !== 6) ||
                (useRecoveryCode && adminCode.trim().length < 8)
              }
            >
              {submitting ? "Verifying..." : "Login to Admin Dashboard"}
            </Button>

            <div className="text-center pt-1">
              <button
                type="button"
                onClick={() => {
                  setUseRecoveryCode((v) => !v);
                  setAdminCode("");
                  setErrorMsg(null);
                }}
                className="text-xs text-ink-muted hover:text-ink underline cursor-pointer"
              >
                {useRecoveryCode
                  ? "Use 6-digit Google Authenticator code instead"
                  : "Use a one-time recovery code"}
              </button>
            </div>
          </form>
        ) : !otpStep ? (
          <>
            {/* Option A: Continue with Google */}
            <div className="space-y-2">
              <a
                href={`/api/v1/auth/google/start?mode=login&next=${encodeURIComponent(safeNext)}`}
                aria-disabled={!googleConfigured}
                onClick={(e) => {
                  if (!googleConfigured) {
                    e.preventDefault();
                    setErrorMsg(
                      OAUTH_ERROR_MESSAGES.GOOGLE_OAUTH_NOT_CONFIGURED ??
                        "Google Sign-In is not configured on this server yet."
                    );
                  }
                }}
                className="w-full min-h-[48px] px-4 py-2.5 rounded-input border border-surface-border bg-surface-white hover:bg-surface-muted text-ink font-semibold text-base inline-flex items-center justify-center gap-3 transition-colors"
              >
                <GoogleIcon />
                <span>Continue with Google</span>
              </a>
              {!authLoading && !googleConfigured && (
                <p className="text-[11px] text-ink-subtle text-center">
                  {authSystemUnavailable
                    ? "Google Sign-In will activate once backend authentication is connected."
                    : "Google Sign-In is not configured on this server."}
                </p>
              )}
            </div>

            <div className="relative flex items-center py-1">
              <div className="flex-grow border-t border-surface-border" />
              <span className="shrink mx-3 text-xs font-bold uppercase text-ink-subtle">
                Or continue with OTP
              </span>
              <div className="flex-grow border-t border-surface-border" />
            </div>

            {/* Method Toggle: Mobile Number vs Email */}
            <div
              role="tablist"
              aria-label="Choose OTP sign-in method"
              className="grid grid-cols-2 gap-2 p-1 rounded-input bg-surface-sand border border-surface-border"
            >
              <button
                type="button"
                role="tab"
                aria-selected={tab === "MOBILE"}
                onClick={() => {
                  setTab("MOBILE");
                  setErrorMsg(null);
                }}
                className={`min-h-[44px] rounded-[6px] text-sm font-bold inline-flex items-center justify-center gap-2 transition-colors cursor-pointer ${
                  tab === "MOBILE"
                    ? "bg-brand-teal text-white"
                    : "text-ink-muted hover:text-ink"
                }`}
              >
                <Phone className="w-4 h-4" />
                <span>Mobile Number</span>
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={tab === "EMAIL"}
                onClick={() => {
                  setTab("EMAIL");
                  setErrorMsg(null);
                }}
                className={`min-h-[44px] rounded-[6px] text-sm font-bold inline-flex items-center justify-center gap-2 transition-colors cursor-pointer ${
                  tab === "EMAIL"
                    ? "bg-brand-teal text-white"
                    : "text-ink-muted hover:text-ink"
                }`}
              >
                <Mail className="w-4 h-4" />
                <span>Email</span>
              </button>
            </div>

            {tab === "MOBILE" ? (
              <form onSubmit={handleRequestOtp} className="space-y-4">
                <div>
                  <label
                    htmlFor="login-phone"
                    className="block text-sm font-bold mb-1.5 text-ink"
                  >
                    Mobile Number
                  </label>
                  <div className="flex gap-2">
                    <div className="w-36 shrink-0">
                      <SelectNative
                        aria-label="Country code"
                        value={countryCode}
                        onChange={(e) => setCountryCode(e.target.value)}
                      >
                        {SUPPORTED_COUNTRY_CODES.map((c) => (
                          <option key={c.code} value={c.code}>
                            {c.label}
                          </option>
                        ))}
                      </SelectNative>
                    </div>
                    <Input
                      id="login-phone"
                      type="tel"
                      inputMode="numeric"
                      autoComplete="tel-national"
                      required
                      value={phone}
                      onChange={(e) => setPhone(e.target.value)}
                      placeholder={
                        countryCode === "+91" ? "9822014210" : "Phone number"
                      }
                    />
                  </div>
                  <p className="text-xs text-ink-muted mt-1.5">
                    We&apos;ll send a 6-digit one-time verification code via SMS (valid for 5 minutes).
                  </p>
                </div>

                {!authLoading && !authSystemUnavailable && !smsConfigured && (
                  <p className="text-xs text-ink-muted font-medium">
                    Mobile SMS OTP delivery is not configured on this server.
                  </p>
                )}

                <Button
                  type="submit"
                  variant="primary"
                  className="w-full"
                  disabled={submitting || authSystemUnavailable || !smsConfigured}
                >
                  {submitting ? "Sending OTP..." : "Continue with Mobile Number"}
                </Button>
              </form>
            ) : (
              <form onSubmit={handleRequestOtp} className="space-y-4">
                <div>
                  <label
                    htmlFor="login-email"
                    className="block text-sm font-bold mb-1.5 text-ink"
                  >
                    Email Address
                  </label>
                  <Input
                    id="login-email"
                    type="email"
                    autoComplete="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="farmer@example.com"
                  />
                  <p className="text-xs text-ink-muted mt-1.5">
                    We&apos;ll email you a 6-digit verification code (valid for 5 minutes).
                  </p>
                </div>

                {!authLoading && !authSystemUnavailable && !emailConfigured && (
                  <p className="text-xs text-ink-muted font-medium">
                    Email OTP delivery is not configured on this server.
                  </p>
                )}

                <Button
                  type="submit"
                  variant="primary"
                  className="w-full"
                  disabled={submitting || authSystemUnavailable || !emailConfigured}
                >
                  {submitting ? "Sending Code..." : "Continue with Email"}
                </Button>
              </form>
            )}
          </>
        ) : (
          /* OTP Verification Screen */
          <form onSubmit={handleVerifyOtp} className="space-y-4">
            <div className="flex items-center justify-between gap-2">
              <button
                type="button"
                onClick={resetToIdentifierInput}
                className="inline-flex items-center gap-1.5 text-xs font-bold text-brand-teal hover:underline cursor-pointer"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                <span>
                  Change {tab === "MOBILE" ? "mobile number" : "email"}
                </span>
              </button>
              <span className="text-xs font-semibold text-ink-muted">
                {maskedTarget}
              </span>
            </div>

            <div>
              <label
                htmlFor="login-otp"
                className="block text-sm font-bold mb-1.5 text-ink"
              >
                Enter 6-Digit Verification Code
              </label>
              <Input
                id="login-otp"
                type="text"
                inputMode="numeric"
                autoComplete="one-time-code"
                maxLength={6}
                pattern="\d{6}"
                required
                value={otp}
                onChange={(e) =>
                  setOtp(e.target.value.replace(/\D/g, "").slice(0, 6))
                }
                placeholder="6-digit code"
                className="text-center tracking-[0.35em] font-mono text-lg font-bold"
              />
              <p className="text-xs text-ink-muted mt-1.5">
                Expires in 5 minutes. Maximum 5 verification attempts.
              </p>
            </div>

            <Button
              type="submit"
              variant="primary"
              className="w-full"
              disabled={submitting || otp.length !== 6}
            >
              {submitting ? "Verifying..." : "Verify & Sign In"}
            </Button>

            <div className="flex items-center justify-between pt-1 text-xs">
              <span className="text-ink-muted">Didn&apos;t receive the code?</span>
              <button
                type="button"
                disabled={countdown > 0 || submitting}
                onClick={() => handleRequestOtp()}
                className="inline-flex items-center gap-1 font-bold text-brand-teal disabled:text-ink-subtle disabled:cursor-not-allowed hover:underline cursor-pointer"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                <span>
                  {countdown > 0
                    ? `Resend OTP in ${countdown}s`
                    : "Resend OTP"}
                </span>
              </button>
            </div>
          </form>
        )}

        {/* Continue as Guest */}
        <div className="pt-4 border-t border-surface-border flex flex-col sm:flex-row items-center justify-between gap-3">
          <div className="flex items-center gap-2 text-xs text-ink-muted">
            <ShieldCheck className="w-4 h-4 text-brand-teal shrink-0" />
            <span>No account needed to browse or check eligibility.</span>
          </div>
          <Link
            href="/schemes"
            className="min-h-[44px] px-4 py-2 rounded-input border border-surface-border bg-surface-sand hover:bg-surface-muted text-sm font-semibold text-ink inline-flex items-center justify-center shrink-0"
          >
            Continue as Guest
          </Link>
        </div>

        {!adminMode && (
          <div className="pt-1 text-center">
            <button
              type="button"
              onClick={() => {
                setAdminMode(true);
                setErrorMsg(null);
                setSuccessMsg(null);
                setDevMockInfo(null);
              }}
              className="inline-flex items-center gap-1.5 text-xs text-ink-subtle hover:text-ink transition-colors cursor-pointer"
            >
              <KeyRound className="w-3 h-3" />
              <span>Admin Access</span>
            </button>
          </div>
        )}
      </Card>
    </div>
  );
}

export default function LoginPage() {
  return (
    <Suspense
      fallback={
        <div className="max-w-lg mx-auto px-4 py-12">
          <Card className="p-8 animate-pulse h-80" />
        </div>
      }
    >
      <LoginPageContent />
    </Suspense>
  );
}
