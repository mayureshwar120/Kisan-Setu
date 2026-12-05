"use client";

import React, { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import * as Dialog from "@radix-ui/react-dialog";
import {
  CheckCircle2,
  Download,
  Link2,
  Mail,
  Phone,
  ShieldCheck,
  Trash2,
} from "lucide-react";
import { authClient } from "@/lib/api/authClient";
import { ApiClientError } from "@/lib/api/kisansetuApi";
import { SUPPORTED_COUNTRY_CODES } from "@/lib/auth/constants";
import { useAppStore } from "@/lib/store/useAppStore";
import { LanguageSwitcher } from "@/components/layout/GlobalControls";
import { Button, Card, Input, SelectNative } from "@/components/ui/primitives";

export default function SettingsPage() {
  const router = useRouter();
  const state = useAppStore();
  const [deleteOpen, setDeleteOpen] = useState(false);

  // Account linking state
  const [linkingChannel, setLinkingChannel] = useState<"SMS" | "EMAIL" | null>(null);
  const [linkCountryCode, setLinkCountryCode] = useState("+91");
  const [linkPhone, setLinkPhone] = useState("");
  const [linkEmail, setLinkEmail] = useState("");
  const [linkOtpSent, setLinkOtpSent] = useState(false);
  const [linkOtp, setLinkOtp] = useState("");
  const [linkDevOtp, setLinkDevOtp] = useState<string | null>(null);
  const [linkBusy, setLinkBusy] = useState(false);

  useEffect(() => {
    if (typeof window === "undefined") return;
    const params = new URLSearchParams(window.location.search);
    const linked = params.get("linked");
    const authErr = params.get("authError");
    if (linked === "google") {
      state.pushToast({
        title: "Google account linked safely",
        variant: "success",
      });
    } else if (authErr) {
      state.pushToast({
        title: "Could not link account",
        description: authErr.replace(/_/g, " "),
        variant: "error",
      });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleRequestLinkOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!linkingChannel) return;
    setLinkBusy(true);
    setLinkDevOtp(null);
    try {
      const res = await authClient.requestOtp({
        channel: linkingChannel,
        purpose: linkingChannel === "SMS" ? "LINK_MOBILE" : "LINK_EMAIL",
        ...(linkingChannel === "SMS"
          ? { phone: linkPhone, countryCode: linkCountryCode }
          : { email: linkEmail }),
      });
      setLinkOtpSent(true);
      if (res.deliveryMode === "DEV_MOCK" && res.devMockOtp) {
        setLinkDevOtp(res.devMockOtp);
      }
      state.pushToast({
        title: `Verification code sent to ${res.maskedTarget}`,
        variant: "success",
      });
    } catch (err) {
      state.pushToast({
        title: "Unable to send verification code",
        description: err instanceof ApiClientError ? err.message : undefined,
        variant: "error",
      });
    } finally {
      setLinkBusy(false);
    }
  };

  const handleVerifyLinkOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!linkingChannel) return;
    setLinkBusy(true);
    try {
      const res = await authClient.verifyOtp({
        channel: linkingChannel,
        purpose: linkingChannel === "SMS" ? "LINK_MOBILE" : "LINK_EMAIL",
        ...(linkingChannel === "SMS"
          ? { phone: linkPhone, countryCode: linkCountryCode }
          : { email: linkEmail }),
        otp: linkOtp,
      });
      state.setAuthenticatedUser(res.user);
      setLinkingChannel(null);
      setLinkOtpSent(false);
      setLinkOtp("");
      setLinkDevOtp(null);
      state.pushToast({
        title:
          linkingChannel === "SMS"
            ? "Mobile number verified & linked"
            : "Email address verified & linked",
        variant: "success",
      });
    } catch (err) {
      state.pushToast({
        title: "Verification failed",
        description: err instanceof ApiClientError ? err.message : undefined,
        variant: "error",
      });
    } finally {
      setLinkBusy(false);
    }
  };

  const handleExportData = () => {
    const payload = {
      exportedAt: new Date().toISOString(),
      note: "KisanSetu DPDP 2023 Farmer Data Export",
      profile: state.wizardProfile,
      savedSchemeIds: state.savedSchemeIds,
      documentStatuses: state.documentStatuses,
      applications: state.applications,
      reminders: state.reminders,
      consents: state.consents,
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], {
      type: "application/json",
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `kisansetu-my-data-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
    state.pushToast({
      title: "Your data JSON export has downloaded",
      variant: "success",
    });
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl sm:text-3xl font-extrabold text-ink">
          Account & Privacy Settings
        </h1>
        <p className="text-sm text-ink-muted mt-1">
          Manage language, notifications, consent permissions, and your DPDP 2023 export & deletion rights.
        </p>
      </div>

      {/* Connected Sign-In Methods & Safe Account Linking */}
      <Card className="p-6 space-y-4">
        <div className="flex items-center gap-2">
          <Link2 className="w-5 h-5 text-brand-teal" />
          <h2 className="font-bold text-lg text-ink">
            Connected Sign-In Methods
          </h2>
        </div>
        <p className="text-sm text-ink-muted">
          Link verified sign-in methods to access the same KisanSetu account without creating duplicates.
        </p>

        <div className="grid gap-3 sm:grid-cols-3">
          {/* Google */}
          <div className="p-3.5 rounded-input bg-surface-sand border border-surface-border space-y-2">
            <p className="text-xs font-bold uppercase text-ink-muted">Google</p>
            {state.authUser?.connectedProviders.includes("GOOGLE") ? (
              <p className="text-xs font-semibold text-trust-verified-fg flex items-center gap-1">
                <CheckCircle2 className="w-4 h-4" />
                <span>Connected ({state.authUser.emailMasked})</span>
              </p>
            ) : (
              <a
                href="/api/v1/auth/google/start?mode=link&next=/me/settings"
                className="inline-flex items-center justify-center min-h-[38px] px-3 rounded-input border border-surface-border bg-surface-white text-xs font-bold text-ink hover:bg-surface-muted"
              >
                Link Google Account
              </a>
            )}
          </div>

          {/* Email */}
          <div className="p-3.5 rounded-input bg-surface-sand border border-surface-border space-y-2">
            <p className="text-xs font-bold uppercase text-ink-muted flex items-center gap-1">
              <Mail className="w-3.5 h-3.5" /> Email
            </p>
            {state.authUser?.emailVerified && state.authUser.emailMasked ? (
              <p className="text-xs font-semibold text-trust-verified-fg flex items-center gap-1">
                <CheckCircle2 className="w-4 h-4" />
                <span>Verified ({state.authUser.emailMasked})</span>
              </p>
            ) : (
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => {
                  setLinkingChannel("EMAIL");
                  setLinkOtpSent(false);
                  setLinkOtp("");
                  setLinkDevOtp(null);
                }}
              >
                Verify &amp; Link Email
              </Button>
            )}
          </div>

          {/* Mobile */}
          <div className="p-3.5 rounded-input bg-surface-sand border border-surface-border space-y-2">
            <p className="text-xs font-bold uppercase text-ink-muted flex items-center gap-1">
              <Phone className="w-3.5 h-3.5" /> Mobile Number
            </p>
            {state.authUser?.phoneVerified && state.authUser.phoneMasked ? (
              <p className="text-xs font-semibold text-trust-verified-fg flex items-center gap-1">
                <CheckCircle2 className="w-4 h-4" />
                <span>Verified ({state.authUser.phoneMasked})</span>
              </p>
            ) : (
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => {
                  setLinkingChannel("SMS");
                  setLinkOtpSent(false);
                  setLinkOtp("");
                  setLinkDevOtp(null);
                }}
              >
                Verify &amp; Link Mobile
              </Button>
            )}
          </div>
        </div>

        {linkingChannel && (
          <div className="p-4 rounded-input border border-brand-teal/30 bg-brand-teal-soft/20 space-y-3">
            <div className="flex items-center justify-between">
              <p className="text-sm font-bold text-ink">
                {linkingChannel === "SMS"
                  ? "Verify Mobile Number to Link"
                  : "Verify Email Address to Link"}
              </p>
              <button
                type="button"
                onClick={() => setLinkingChannel(null)}
                className="text-xs font-semibold text-ink-muted hover:text-ink cursor-pointer"
              >
                Cancel
              </button>
            </div>

            {linkDevOtp && (
              <p className="text-xs bg-brand-turmeric-soft px-3 py-2 rounded font-semibold">
                Dev Mock OTP: <code className="font-mono font-bold">{linkDevOtp}</code>
              </p>
            )}

            {!linkOtpSent ? (
              <form onSubmit={handleRequestLinkOtp} className="flex flex-wrap gap-2">
                {linkingChannel === "SMS" ? (
                  <>
                    <div className="w-32">
                      <SelectNative
                        aria-label="Country code"
                        value={linkCountryCode}
                        onChange={(e) => setLinkCountryCode(e.target.value)}
                      >
                        {SUPPORTED_COUNTRY_CODES.map((c) => (
                          <option key={c.code} value={c.code}>
                            {c.label}
                          </option>
                        ))}
                      </SelectNative>
                    </div>
                    <Input
                      type="tel"
                      required
                      value={linkPhone}
                      onChange={(e) => setLinkPhone(e.target.value)}
                      placeholder="10-digit mobile number"
                      className="flex-1 min-w-[180px]"
                    />
                  </>
                ) : (
                  <Input
                    type="email"
                    required
                    value={linkEmail}
                    onChange={(e) => setLinkEmail(e.target.value)}
                    placeholder="farmer@example.com"
                    className="flex-1 min-w-[200px]"
                  />
                )}
                <Button type="submit" variant="primary" size="sm" disabled={linkBusy}>
                  {linkBusy ? "Sending..." : "Send OTP"}
                </Button>
              </form>
            ) : (
              <form onSubmit={handleVerifyLinkOtp} className="flex flex-wrap gap-2">
                <Input
                  type="text"
                  inputMode="numeric"
                  maxLength={6}
                  required
                  value={linkOtp}
                  onChange={(e) =>
                    setLinkOtp(e.target.value.replace(/\D/g, "").slice(0, 6))
                  }
                  placeholder="Enter 6-digit OTP"
                  className="w-48 font-mono tracking-widest"
                />
                <Button
                  type="submit"
                  variant="primary"
                  size="sm"
                  disabled={linkBusy || linkOtp.length !== 6}
                >
                  {linkBusy ? "Verifying..." : "Verify & Link"}
                </Button>
              </form>
            )}
          </div>
        )}
      </Card>

      {/* Language */}
      <Card className="p-6 space-y-3">
        <h2 className="font-bold text-lg text-ink">Interface Language</h2>
        <p className="text-sm text-ink-muted">
          Choose your primary language across all KisanSetu screens.
        </p>
        <LanguageSwitcher />
      </Card>

      {/* Notification Preferences */}
      <Card className="p-6 space-y-4">
        <h2 className="font-bold text-lg text-ink">Notification Preferences</h2>
        <div className="space-y-3">
          <label className="flex items-center justify-between gap-3 p-3 rounded-input bg-surface-sand cursor-pointer">
            <div>
              <p className="font-semibold text-sm text-ink">In-App Reminders & Scheme Change Alerts</p>
              <p className="text-xs text-ink-muted">Show updates when saved schemes change or expire</p>
            </div>
            <input
              type="checkbox"
              checked={state.notificationPrefs.inApp}
              onChange={(e) => state.updateNotificationPrefs({ inApp: e.target.checked })}
              className="w-5 h-5 accent-brand-teal"
            />
          </label>

          <label className="flex items-center justify-between gap-3 p-3 rounded-input bg-surface-sand cursor-pointer">
            <div>
              <p className="font-semibold text-sm text-ink">SMS Deadline Reminders (Opt-in)</p>
              <p className="text-xs text-ink-muted">Receive alerts 5 days before scheme deadlines</p>
            </div>
            <input
              type="checkbox"
              checked={state.notificationPrefs.sms}
              onChange={(e) => state.updateNotificationPrefs({ sms: e.target.checked })}
              className="w-5 h-5 accent-brand-teal"
            />
          </label>

          <label className="flex items-center justify-between gap-3 p-3 rounded-input bg-surface-sand cursor-pointer">
            <div>
              <p className="font-semibold text-sm text-ink">Quiet Hours (9:00 PM – 7:00 AM)</p>
              <p className="text-xs text-ink-muted">Do not send SMS alerts at night</p>
            </div>
            <input
              type="checkbox"
              checked={state.notificationPrefs.quietHours}
              onChange={(e) => state.updateNotificationPrefs({ quietHours: e.target.checked })}
              className="w-5 h-5 accent-brand-teal"
            />
          </label>

          <div className="max-w-xs">
            <label htmlFor="pref-freq" className="block text-sm font-semibold mb-1">
              Alert Frequency Cap
            </label>
            <SelectNative
              id="pref-freq"
              value={state.notificationPrefs.frequency}
              onChange={(e) =>
                state.updateNotificationPrefs({
                  frequency: e.target.value as "IMMEDIATE" | "WEEKLY",
                })
              }
            >
              <option value="IMMEDIATE">Immediate (Max 2 per week)</option>
              <option value="WEEKLY">Weekly Digest Summary</option>
            </SelectNative>
          </div>
        </div>
      </Card>

      {/* Consent History */}
      <Card className="p-6 space-y-4">
        <div className="flex items-center gap-2">
          <ShieldCheck className="w-5 h-5 text-brand-teal" />
          <h2 className="font-bold text-lg text-ink">Consent History (DPDP 2023)</h2>
        </div>
        <div className="space-y-3 text-sm">
          <label className="flex items-center justify-between gap-3 p-3 rounded-input border border-surface-border cursor-pointer">
            <div>
              <p className="font-semibold text-ink">Store Farm Profile & Eligibility Runs</p>
              <p className="text-xs text-ink-muted">Granted on account sign-in · Purpose: Pre-fill wizard & recommendations</p>
            </div>
            <input
              type="checkbox"
              checked={state.consents.eligibilityStorage}
              onChange={(e) => state.updateConsents({ eligibilityStorage: e.target.checked })}
              className="w-5 h-5 accent-brand-teal"
            />
          </label>
          <label className="flex items-center justify-between gap-3 p-3 rounded-input border border-surface-border cursor-pointer">
            <div>
              <p className="font-semibold text-ink">Deadline & Verification Change Alerts</p>
              <p className="text-xs text-ink-muted">Purpose: Notify when saved scheme rules update</p>
            </div>
            <input
              type="checkbox"
              checked={state.consents.reminderAlerts}
              onChange={(e) => state.updateConsents({ reminderAlerts: e.target.checked })}
              className="w-5 h-5 accent-brand-teal"
            />
          </label>
        </div>
      </Card>

      {/* Data Export & Account Deletion */}
      <Card className="p-6 space-y-4 border-brand-terracotta/40">
        <h2 className="font-bold text-lg text-ink">Your Data Portability & Erasure Rights</h2>
        <div className="flex flex-wrap gap-3">
          <Button type="button" variant="outline" onClick={handleExportData}>
            <Download className="w-4 h-4 text-brand-teal" />
            <span>Download My Data (JSON)</span>
          </Button>

          <Dialog.Root open={deleteOpen} onOpenChange={setDeleteOpen}>
            <Dialog.Trigger asChild>
              <Button type="button" variant="danger">
                <Trash2 className="w-4 h-4" />
                <span>Delete My Account & Data</span>
              </Button>
            </Dialog.Trigger>
            <Dialog.Portal>
              <Dialog.Overlay className="fixed inset-0 bg-black/50 z-50" />
              <Dialog.Content className="fixed left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 z-50 w-[92vw] max-w-md bg-surface-white rounded-card border border-surface-border shadow-elevated p-6 space-y-4">
                <Dialog.Title className="text-lg font-bold text-brand-terracotta">
                  Permanently Delete Account Data?
                </Dialog.Title>
                <Dialog.Description className="text-sm text-ink-muted">
                  This will erase your saved schemes, farm profile, self-reported applications, and reminders from KisanSetu. Official government applications on external portals are unaffected.
                </Dialog.Description>
                <div className="flex justify-end gap-2 pt-2">
                  <Dialog.Close asChild>
                    <Button type="button" variant="outline">
                      Cancel
                    </Button>
                  </Dialog.Close>
                  <Button
                    type="button"
                    variant="danger"
                    onClick={async () => {
                      await state.deleteAccountData();
                      setDeleteOpen(false);
                      state.pushToast({ title: "Account data erased" });
                      router.push("/");
                    }}
                  >
                    Yes, Erase All Data
                  </Button>
                </div>
              </Dialog.Content>
            </Dialog.Portal>
          </Dialog.Root>
        </div>
      </Card>
    </div>
  );
}
