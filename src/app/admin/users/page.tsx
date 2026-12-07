"use client";

import React, { useCallback, useEffect, useState } from "react";
import * as Dialog from "@radix-ui/react-dialog";
import {
  CheckCircle2,
  History,
  KeyRound,
  Plus,
  ShieldCheck,
  Users,
  X,
} from "lucide-react";
import { adminClient } from "@/lib/api/adminClient";
import { ApiClientError } from "@/lib/api/kisansetuApi";
import { useAppStore } from "@/lib/store/useAppStore";
import type { AdminUsersAuditData } from "@/services/admin/adminService";
import {
  Button,
  Card,
  ErrorState,
  Input,
  SelectNative,
  SkeletonCard,
} from "@/components/ui/primitives";

type EnrollStep = "FORM" | "QR" | "RECOVERY";

export default function AdminUsersAndAuditPage() {
  const authUser = useAppStore((s) => s.authUser);
  const pushToast = useAppStore((s) => s.pushToast);
  const [data, setData] = useState<AdminUsersAuditData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Authenticated NATIONAL_LEAD staff enrollment modal state
  const [enrollOpen, setEnrollOpen] = useState(false);
  const [enrollStep, setEnrollStep] = useState<EnrollStep>("FORM");
  const [staffEmail, setStaffEmail] = useState("");
  const [staffName, setStaffName] = useState("");
  const [staffRole, setStaffRole] = useState<
    "REVIEWER" | "STATE_STEWARD" | "NATIONAL_LEAD"
  >("REVIEWER");
  const [allowReenroll, setAllowReenroll] = useState(false);
  const [enrollBusy, setEnrollBusy] = useState(false);
  const [enrollError, setEnrollError] = useState<string | null>(null);
  const [pendingUserId, setPendingUserId] = useState<string | null>(null);
  const [qrSvg, setQrSvg] = useState<string | null>(null);
  const [manualKey, setManualKey] = useState<string | null>(null);
  const [confirmCode, setConfirmCode] = useState("");
  const [recoveryCodes, setRecoveryCodes] = useState<string[]>([]);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await adminClient.getUsersAndAudit();
      setData(res);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Failed to load staff users & audit logs."
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const resetEnrollmentModal = () => {
    setEnrollStep("FORM");
    setStaffEmail("");
    setStaffName("");
    setStaffRole("REVIEWER");
    setAllowReenroll(false);
    setEnrollError(null);
    setPendingUserId(null);
    setQrSvg(null);
    setManualKey(null);
    setConfirmCode("");
    setRecoveryCodes([]);
  };

  const handleStartEnroll = async (e: React.FormEvent) => {
    e.preventDefault();
    setEnrollError(null);
    setEnrollBusy(true);
    try {
      const res = await adminClient.startStaffEnrollment({
        email: staffEmail,
        displayName: staffName.trim() || undefined,
        role: staffRole,
        allowReenroll,
      });
      setPendingUserId(res.userId);
      setQrSvg(res.qrSvg);
      setManualKey(res.manualKey);
      setConfirmCode("");
      setEnrollStep("QR");
    } catch (err) {
      setEnrollError(
        err instanceof ApiClientError
          ? err.message
          : "Unable to initiate administrator enrollment."
      );
    } finally {
      setEnrollBusy(false);
    }
  };

  const handleConfirmEnroll = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!pendingUserId) return;
    setEnrollError(null);
    setEnrollBusy(true);
    try {
      const res = await adminClient.confirmStaffEnrollment({
        userId: pendingUserId,
        code: confirmCode,
      });
      setRecoveryCodes(res.recoveryCodes);
      setQrSvg(null);
      setManualKey(null);
      setConfirmCode("");
      setEnrollStep("RECOVERY");
      pushToast({
        title: "Staff Google Authenticator enrolled",
        variant: "success",
      });
      void load();
    } catch (err) {
      setEnrollError(
        err instanceof ApiClientError
          ? err.message
          : "Verification failed. Enter the current 6-digit code."
      );
    } finally {
      setEnrollBusy(false);
    }
  };

  const isNationalLead = authUser?.role === "NATIONAL_LEAD";

  return (
    <div className="space-y-8">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-extrabold text-ink flex items-center gap-2">
            <Users className="w-6 h-6 text-brand-teal" />
            Staff Users, Role Permissions &amp; Audit Log
          </h1>
          <p className="text-sm text-ink-muted">
            Role-based access control for content stewards, reviewers, and national leads.
          </p>
        </div>

        {isNationalLead && (
          <Button
            type="button"
            variant="primary"
            onClick={() => {
              resetEnrollmentModal();
              setEnrollOpen(true);
            }}
            className="inline-flex items-center gap-2 shrink-0"
          >
            <Plus className="w-4 h-4" />
            <span>Enroll Staff Authenticator</span>
          </Button>
        )}
      </div>

      {loading ? (
        <SkeletonCard />
      ) : error || !data ? (
        <ErrorState
          message={error ?? "Unable to load users and audit log."}
          onRetry={() => void load()}
        />
      ) : (
        <>
          <Card className="overflow-hidden">
            <div className="p-4 border-b border-surface-border font-bold text-ink">
              Authorized Staff Accounts ({data.staffUsers.length})
            </div>
            {data.staffUsers.length === 0 ? (
              <p className="p-4 text-sm text-ink-muted">
                No staff user rows found in database.
              </p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-sm">
                  <thead>
                    <tr className="bg-surface-sand border-b border-surface-border text-xs uppercase text-ink-muted">
                      <th className="py-3 px-4 font-bold">Staff Member</th>
                      <th className="py-3 px-4 font-bold">Role</th>
                      <th className="py-3 px-4 font-bold">Authenticator</th>
                      <th className="py-3 px-4 font-bold">Status</th>
                      <th className="py-3 px-4 font-bold">Last Login</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-surface-border/70">
                    {data.staffUsers.map((u) => (
                      <tr key={u.id}>
                        <td className="py-3 px-4">
                          <p className="font-bold text-ink">{u.name}</p>
                          <p className="text-xs text-ink-muted">{u.email}</p>
                        </td>
                        <td className="py-3 px-4">
                          <span className="px-2.5 py-0.5 rounded-full text-xs font-bold bg-brand-teal-soft text-brand-teal">
                            {u.role}
                          </span>
                        </td>
                        <td className="py-3 px-4">
                          {u.totpEnabled ? (
                            <span className="inline-flex items-center gap-1 text-xs font-bold text-trust-verified-fg">
                              <KeyRound className="w-3.5 h-3.5" />
                              TOTP Active
                            </span>
                          ) : (
                            <span className="text-xs font-medium text-ink-muted">
                              Not Enrolled
                            </span>
                          )}
                        </td>
                        <td className="py-3 px-4">
                          <span className="inline-flex items-center gap-1 text-xs font-bold text-trust-verified-fg">
                            <ShieldCheck className="w-3.5 h-3.5" />
                            {u.isActive ? "Active" : "Disabled"}
                          </span>
                        </td>
                        <td className="py-3 px-4 text-xs text-ink-muted">
                          {u.lastLoginAt ?? "Never"}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </Card>

          <Card className="overflow-hidden">
            <div className="p-4 border-b border-surface-border font-bold text-ink flex items-center gap-2">
              <History className="w-4 h-4 text-brand-teal" />
              Database Sync &amp; Audit Log ({data.auditLogs.length} entries)
            </div>
            {data.auditLogs.length === 0 ? (
              <p className="p-4 text-sm text-ink-muted">
                No sync or audit entries recorded yet.
              </p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-sm">
                  <thead>
                    <tr className="bg-surface-sand border-b border-surface-border text-xs uppercase text-ink-muted">
                      <th className="py-3 px-4 font-bold">Timestamp</th>
                      <th className="py-3 px-4 font-bold">Actor</th>
                      <th className="py-3 px-4 font-bold">Action</th>
                      <th className="py-3 px-4 font-bold">Summary</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-surface-border/70">
                    {data.auditLogs.map((log) => (
                      <tr key={log.id}>
                        <td className="py-3 px-4 text-xs text-ink-muted whitespace-nowrap">
                          {log.timestamp}
                        </td>
                        <td className="py-3 px-4 font-semibold text-ink">{log.actor}</td>
                        <td className="py-3 px-4">
                          <span className="px-2 py-0.5 rounded bg-surface-sand border border-surface-border text-xs font-bold">
                            {log.action}
                          </span>
                        </td>
                        <td className="py-3 px-4 text-xs text-ink-muted">{log.summary}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </Card>
        </>
      )}

      <Dialog.Root
        open={enrollOpen}
        onOpenChange={(open) => {
          setEnrollOpen(open);
          if (!open) resetEnrollmentModal();
        }}
      >
        <Dialog.Portal>
          <Dialog.Overlay className="fixed inset-0 bg-black/50 z-50" />
          <Dialog.Content className="fixed left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 z-50 w-[94vw] max-w-lg bg-surface-white rounded-card border border-surface-border shadow-elevated p-6 space-y-4 max-h-[90vh] overflow-y-auto">
            <div className="flex items-start justify-between gap-3">
              <Dialog.Title className="text-lg font-extrabold text-ink flex items-center gap-2">
                <KeyRound className="w-5 h-5 text-brand-teal" />
                <span>Staff Google Authenticator Enrollment</span>
              </Dialog.Title>
              <Dialog.Close asChild>
                <button
                  type="button"
                  aria-label="Close enrollment dialog"
                  className="p-2 rounded-input hover:bg-surface-muted text-ink-muted cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </Dialog.Close>
            </div>

            {enrollError && (
              <div
                role="alert"
                className="p-3 rounded-input bg-brand-terracotta-soft border border-brand-terracotta/40 text-xs sm:text-sm text-brand-terracotta"
              >
                {enrollError}
              </div>
            )}

            {enrollStep === "FORM" && (
              <form onSubmit={handleStartEnroll} className="space-y-4">
                <Dialog.Description className="text-xs sm:text-sm text-ink-muted">
                  Only National Leads can provision or re-enroll staff authenticators.
                </Dialog.Description>
                <div>
                  <label
                    htmlFor="enroll-staff-email"
                    className="block text-sm font-bold mb-1 text-ink"
                  >
                    Staff Email
                  </label>
                  <Input
                    id="enroll-staff-email"
                    type="email"
                    required
                    value={staffEmail}
                    onChange={(e) => setStaffEmail(e.target.value)}
                    placeholder="steward@kisansetu.org"
                  />
                </div>
                <div>
                  <label
                    htmlFor="enroll-staff-name"
                    className="block text-sm font-bold mb-1 text-ink"
                  >
                    Display Name (optional)
                  </label>
                  <Input
                    id="enroll-staff-name"
                    type="text"
                    value={staffName}
                    onChange={(e) => setStaffName(e.target.value)}
                    placeholder="State Steward"
                  />
                </div>
                <div>
                  <label
                    htmlFor="enroll-staff-role"
                    className="block text-sm font-bold mb-1 text-ink"
                  >
                    Staff Role
                  </label>
                  <SelectNative
                    id="enroll-staff-role"
                    value={staffRole}
                    onChange={(e) =>
                      setStaffRole(
                        e.target.value as
                          | "REVIEWER"
                          | "STATE_STEWARD"
                          | "NATIONAL_LEAD"
                      )
                    }
                  >
                    <option value="REVIEWER">REVIEWER</option>
                    <option value="STATE_STEWARD">STATE_STEWARD</option>
                    <option value="NATIONAL_LEAD">NATIONAL_LEAD</option>
                  </SelectNative>
                </div>
                <label className="flex items-center gap-2 text-xs text-ink-muted cursor-pointer">
                  <input
                    type="checkbox"
                    checked={allowReenroll}
                    onChange={(e) => setAllowReenroll(e.target.checked)}
                  />
                  <span>Replace existing TOTP credential if already enrolled</span>
                </label>
                <div className="flex justify-end gap-2 pt-2">
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => setEnrollOpen(false)}
                  >
                    Cancel
                  </Button>
                  <Button type="submit" variant="primary" disabled={enrollBusy}>
                    {enrollBusy ? "Generating..." : "Generate QR Code"}
                  </Button>
                </div>
              </form>
            )}

            {enrollStep === "QR" && qrSvg && (
              <form onSubmit={handleConfirmEnroll} className="space-y-4">
                <Dialog.Description className="text-xs sm:text-sm text-ink-muted">
                  Scan this QR code in Google Authenticator, then enter the first 6-digit code to confirm enrollment.
                </Dialog.Description>
                <div className="flex flex-col items-center p-4 rounded-card bg-white border border-surface-border">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={`data:image/svg+xml;utf8,${encodeURIComponent(qrSvg)}`}
                    alt="Google Authenticator enrollment QR code"
                    width={200}
                    height={200}
                  />
                  {manualKey && (
                    <p className="mt-3 text-xs text-ink-muted text-center break-all">
                      Manual key:{" "}
                      <code className="font-mono font-bold text-ink select-all">
                        {manualKey}
                      </code>
                    </p>
                  )}
                </div>
                <div>
                  <label
                    htmlFor="enroll-confirm-code"
                    className="block text-sm font-bold mb-1 text-ink"
                  >
                    First 6-Digit Authenticator Code
                  </label>
                  <Input
                    id="enroll-confirm-code"
                    type="text"
                    inputMode="numeric"
                    maxLength={6}
                    pattern="\d{6}"
                    required
                    value={confirmCode}
                    onChange={(e) =>
                      setConfirmCode(e.target.value.replace(/\D/g, "").slice(0, 6))
                    }
                    placeholder="6-digit code"
                    className="text-center tracking-[0.35em] font-mono text-lg font-bold"
                  />
                </div>
                <div className="flex justify-end gap-2">
                  <Button
                    type="submit"
                    variant="primary"
                    disabled={enrollBusy || confirmCode.length !== 6}
                  >
                    {enrollBusy ? "Confirming..." : "Confirm Enrollment"}
                  </Button>
                </div>
              </form>
            )}

            {enrollStep === "RECOVERY" && (
              <div className="space-y-4">
                <div className="p-3 rounded-input bg-trust-verified-bg border border-trust-verified-border text-xs sm:text-sm text-trust-verified-fg flex items-start gap-2">
                  <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>
                    Enrollment confirmed. Save these one-time recovery codes now — they will never be shown again.
                  </span>
                </div>
                <div className="grid grid-cols-2 gap-2 p-3 rounded-input bg-surface-sand border border-surface-border font-mono text-xs font-bold text-ink">
                  {recoveryCodes.map((code) => (
                    <div key={code} className="px-2 py-1 bg-white rounded border border-surface-border text-center select-all">
                      {code}
                    </div>
                  ))}
                </div>
                <div className="flex justify-end">
                  <Button
                    type="button"
                    variant="primary"
                    onClick={() => setEnrollOpen(false)}
                  >
                    Done
                  </Button>
                </div>
              </div>
            )}
          </Dialog.Content>
        </Dialog.Portal>
      </Dialog.Root>
    </div>
  );
}
