"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  Bot,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  ExternalLink,
  SlidersHorizontal,
  Sparkles,
  XCircle,
} from "lucide-react";
import { useAppStore } from "@/lib/store/useAppStore";
import { adminClient } from "@/lib/api/adminClient";
import type { AdminSchemeSummaryItem } from "@/services/admin/adminService";
import { getAdminVerificationBadge } from "@/integrations/government/shared/labels";
import { assessVerificationBundle } from "@/integrations/government/verification/verifier";
import { getClassificationBadge } from "@/integrations/government/verification/labels";
import { DEFAULT_VERIFICATION_THRESHOLDS } from "@/integrations/government/verification/config";
import type { VerificationClassification } from "@/integrations/government/verification/types";
import type { VerificationState } from "@/types/domain";
import {
  Button,
  Card,
  EmptyState,
  ErrorState,
  Input,
  SkeletonCard,
} from "@/components/ui/primitives";

const CLASSIFICATION_ORDER: VerificationClassification[] = [
  "HIGH_CONFIDENCE",
  "NEEDS_REVIEW",
  "CONFLICT_DETECTED",
  "OUTDATED",
  "REJECTED",
];

interface BatchOutcomeState {
  decision: "APPROVE" | "REJECT";
  totalRequested: number;
  succeeded: { versionId: string; schemeName: string; newVerificationState: string }[];
  failed: { versionId: string; schemeName: string; reason: string }[];
}

export function BulkReviewDashboard() {
  const authUser = useAppStore((s) => s.authUser);
  const pushToast = useAppStore((s) => s.pushToast);

  const [schemeItems, setSchemeItems] = useState<AdminSchemeSummaryItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [submittingBatch, setSubmittingBatch] = useState(false);

  const [highConfThreshold, setHighConfThreshold] = useState<number>(
    DEFAULT_VERIFICATION_THRESHOLDS.highConfidenceMinScore
  );
  const [freshnessStaleDays, setFreshnessStaleDays] = useState<number>(
    DEFAULT_VERIFICATION_THRESHOLDS.freshnessStaleDays
  );
  const [activeTab, setActiveTab] = useState<
    VerificationClassification | "ALL"
  >("ALL");
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [batchNote, setBatchNote] = useState("");
  const [allowNeedsReviewOverride, setAllowNeedsReviewOverride] = useState(false);
  const [expandedEvidenceIds, setExpandedEvidenceIds] = useState<string[]>([]);
  const [batchOutcome, setBatchOutcome] = useState<BatchOutcomeState | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await adminClient.listSchemes();
      setSchemeItems(res.items);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Unable to load review queue from backend API."
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const pendingList = useMemo(
    () =>
      schemeItems.filter(
        (s) =>
          s.latestVersionId &&
          (s.verificationState === "UNVERIFIED" ||
            s.verificationState === "UNDER_REVIEW" ||
            s.verificationState === "STALE" ||
            s.verificationState === "WITHDRAWN")
      ),
    [schemeItems]
  );

  const assessedItems = useMemo(() => {
    return pendingList.map((item) => {
      const report = assessVerificationBundle(
        {
          targetId: item.latestVersionId ?? item.id,
          versionId: item.latestVersionId,
          externalSchemeId: item.officialCode,
          schemeName: item.nameEn,
          jurisdictionLabel:
            item.level === "CENTRAL"
              ? "Central"
              : `State (${item.stateCode ?? "MH"})`,
          department: item.departmentNameEn,
          officialUrls: item.officialPortalUrl ? [item.officialPortalUrl] : [],
          docRefs: item.officialCode ? [item.officialCode] : [],
          sourceKinds: ["PORTAL"],
          retrievedAt: item.verifiedAt ?? new Date().toISOString().slice(0, 10),
          expiresAt: item.expiresAt,
          isStaleState: item.verificationState === "STALE",
          benefits: item.shortBenefitEn ? [item.shortBenefitEn] : [],
          eligibility: [],
          documents: [],
          deadlines: "UNKNOWN",
          applicationSteps: [],
          maxBenefitInr: item.maxBenefitInr,
          rawSourceText: `${item.nameEn} ${item.shortBenefitEn} ${item.departmentNameEn}`,
          translationReviewRequired: !item.hiReviewed || !item.mrReviewed,
        },
        {
          thresholds: {
            highConfidenceMinScore: highConfThreshold,
            freshnessStaleDays,
          },
        }
      );
      return { item, report };
    });
  }, [pendingList, highConfThreshold, freshnessStaleDays]);

  const groupedCounts = useMemo(() => {
    const counts: Record<VerificationClassification, number> = {
      HIGH_CONFIDENCE: 0,
      NEEDS_REVIEW: 0,
      CONFLICT_DETECTED: 0,
      OUTDATED: 0,
      REJECTED: 0,
    };
    for (const x of assessedItems) {
      counts[x.report.classification] += 1;
    }
    return counts;
  }, [assessedItems]);

  const visibleItems = useMemo(() => {
    const list =
      activeTab === "ALL"
        ? assessedItems
        : assessedItems.filter((x) => x.report.classification === activeTab);
    return [...list].sort(
      (a, b) =>
        b.report.confidence.overallScore - a.report.confidence.overallScore
    );
  }, [assessedItems, activeTab]);

  const toggleSelect = (versionId: string) => {
    setSelectedIds((prev) =>
      prev.includes(versionId)
        ? prev.filter((x) => x !== versionId)
        : [...prev, versionId]
    );
  };

  const selectAllHighConfidence = () => {
    const highIds = assessedItems
      .filter((x) => x.report.classification === "HIGH_CONFIDENCE")
      .map((x) => x.item.latestVersionId!)
      .filter(Boolean);
    setSelectedIds(highIds);
  };

  const toggleEvidenceExpand = (versionId: string) => {
    setExpandedEvidenceIds((prev) =>
      prev.includes(versionId)
        ? prev.filter((x) => x !== versionId)
        : [...prev, versionId]
    );
  };

  const runBatchDecision = async (decision: "APPROVE" | "REJECT") => {
    if (selectedIds.length === 0 || submittingBatch) return;

    if (decision === "REJECT" && !batchNote.trim()) {
      pushToast({
        title: "Rejection Reason Required",
        description: "Enter a clear batch rejection reason before rejecting schemes.",
        variant: "error",
      });
      return;
    }

    setSubmittingBatch(true);
    try {
      const payloadItems = selectedIds.map((verId) => {
        const match = assessedItems.find((x) => x.item.latestVersionId === verId);
        return {
          versionId: verId,
          schemeName: match?.item.nameEn,
          classification: match?.report.classification ?? "NEEDS_REVIEW",
        };
      });

      const res = await adminClient.bulkReviewVersions({
        decision,
        items: payloadItems,
        rejectionReason: decision === "REJECT" ? batchNote.trim() : undefined,
        approvalNote: decision === "APPROVE" ? batchNote.trim() || undefined : undefined,
        allowNeedsReviewOverride,
      });

      setBatchOutcome({
        decision,
        totalRequested: res.totalRequested,
        succeeded: res.succeeded,
        failed: res.failed,
      });
      setSelectedIds(res.failed.map((f) => f.versionId));
      await load();

      pushToast({
        title: `Batch ${decision === "APPROVE" ? "Approval" : "Rejection"} Complete`,
        description: `${res.succeededCount} succeeded, ${res.failedCount} failed.`,
        variant:
          res.failedCount === 0
            ? "success"
            : res.succeededCount > 0
              ? "warning"
              : "error",
      });
    } catch (err) {
      pushToast({
        title: "Bulk review request failed",
        description: err instanceof Error ? err.message : "Backend API unavailable.",
        variant: "error",
      });
    } finally {
      setSubmittingBatch(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-extrabold text-ink flex items-center gap-2">
            <Sparkles className="w-6 h-6 text-brand-teal" />
            <span>AI-Assisted Verification & Bulk Review Dashboard</span>
          </h1>
          <p className="text-sm text-ink-muted mt-1">
            Automated source checking, confidence scoring (0–100), and safe batch human approval grouped by classification.
          </p>
        </div>
        {authUser && (
          <span className="px-3 py-1.5 rounded-input bg-surface-white border border-surface-border text-xs font-semibold text-ink">
            Reviewer: {authUser.displayName || authUser.emailMasked} ({authUser.role})
          </span>
        )}
      </div>

      {/* Advisory Invariant Banner */}
      <Card className="p-4 border-brand-teal/40 bg-brand-teal/5 flex items-start gap-3">
        <Bot className="w-5 h-5 text-brand-teal shrink-0 mt-0.5" />
        <div className="text-xs space-y-1">
          <p className="font-bold text-ink">
            Human-in-the-Loop Governance Enforced (Zero Auto-Publish Policy)
          </p>
          <p className="text-ink-muted">
            AI verification and confidence scores (0–100) are strictly advisory. High confidence speeds up batch review but <strong>never</strong> automatically marks a scheme <code>VERIFIED</code> or <code>PUBLISHED_LIVE</code>. Two-person approval (author cannot self-approve) and official citations remain enforced per scheme in PostgreSQL.
          </p>
        </div>
      </Card>

      {/* Configurable Thresholds */}
      <Card className="p-4 flex flex-wrap items-end justify-between gap-4">
        <div className="flex items-center gap-2 text-sm font-bold text-ink">
          <SlidersHorizontal className="w-4 h-4 text-brand-teal" />
          <span>Configurable Verification Thresholds</span>
        </div>
        <div className="flex flex-wrap items-end gap-4 text-xs">
          <div>
            <label htmlFor="thr-high" className="block font-bold text-ink-muted mb-1">
              High Confidence Min Score (60–100)
            </label>
            <Input
              id="thr-high"
              type="number"
              min={60}
              max={100}
              value={highConfThreshold}
              onChange={(e) =>
                setHighConfThreshold(
                  Math.max(60, Math.min(100, Number(e.target.value) || 85))
                )
              }
              className="w-32"
            />
          </div>
          <div>
            <label htmlFor="thr-stale" className="block font-bold text-ink-muted mb-1">
              Freshness Max Age (Days)
            </label>
            <Input
              id="thr-stale"
              type="number"
              min={7}
              max={1095}
              value={freshnessStaleDays}
              onChange={(e) =>
                setFreshnessStaleDays(
                  Math.max(7, Math.min(1095, Number(e.target.value) || 180))
                )
              }
              className="w-32"
            />
          </div>
        </div>
      </Card>

      {loading ? (
        <div className="space-y-4">
          <SkeletonCard />
          <SkeletonCard />
        </div>
      ) : error ? (
        <ErrorState message={error} onRetry={() => void load()} />
      ) : (
        <>
          {/* Classification Group Tabs */}
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => setActiveTab("ALL")}
              className={`px-3.5 py-2 rounded-input text-xs font-bold border transition-colors cursor-pointer ${
                activeTab === "ALL"
                  ? "bg-ink text-white border-ink"
                  : "bg-surface-white text-ink border-surface-border hover:bg-surface-sand"
              }`}
            >
              All Queued ({assessedItems.length})
            </button>
            {CLASSIFICATION_ORDER.map((cls) => {
              const badge = getClassificationBadge(cls);
              const count = groupedCounts[cls];
              return (
                <button
                  key={cls}
                  type="button"
                  onClick={() => setActiveTab(cls)}
                  className={`px-3.5 py-2 rounded-input text-xs font-bold border transition-colors cursor-pointer ${
                    activeTab === cls
                      ? "ring-2 ring-brand-teal " + badge.className
                      : "bg-surface-white text-ink border-surface-border hover:bg-surface-sand"
                  }`}
                >
                  {badge.shortLabel} ({count})
                </button>
              );
            })}
          </div>

          {pendingList.length === 0 ? (
            <EmptyState
              title="Verification & Review Queue is clear!"
              body="No pending or stale scheme versions are waiting in PostgreSQL."
            />
          ) : (
            <>
              <Card className="p-4 space-y-3 border-2 border-surface-border sticky top-2 z-10 shadow-card bg-surface-white">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex flex-wrap items-center gap-2">
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      onClick={selectAllHighConfidence}
                    >
                      Select All High Confidence ({groupedCounts.HIGH_CONFIDENCE})
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      onClick={() => setSelectedIds([])}
                      disabled={selectedIds.length === 0}
                    >
                      Clear ({selectedIds.length})
                    </Button>
                    <span className="text-xs font-bold text-brand-teal px-2">
                      {selectedIds.length} selected
                    </span>
                  </div>

                  <label className="flex items-center gap-2 text-xs text-ink cursor-pointer">
                    <input
                      type="checkbox"
                      checked={allowNeedsReviewOverride}
                      onChange={(e) => setAllowNeedsReviewOverride(e.target.checked)}
                      className="w-4 h-4 accent-brand-teal"
                    />
                    <span>Allow approving selected NEEDS REVIEW items</span>
                  </label>
                </div>

                <div className="flex flex-col md:flex-row gap-3">
                  <Input
                    value={batchNote}
                    onChange={(e) => setBatchNote(e.target.value)}
                    placeholder="Batch approval note or mandatory rejection reason..."
                    aria-label="Batch review note or rejection reason"
                  />
                  <div className="flex flex-wrap gap-2 shrink-0">
                    <Button
                      type="button"
                      variant="danger"
                      size="sm"
                      disabled={selectedIds.length === 0 || submittingBatch}
                      onClick={() => void runBatchDecision("REJECT")}
                    >
                      <XCircle className="w-4 h-4" />
                      <span>Reject Selected ({selectedIds.length})</span>
                    </Button>
                    <Button
                      type="button"
                      variant="primary"
                      size="sm"
                      disabled={selectedIds.length === 0 || submittingBatch}
                      onClick={() => void runBatchDecision("APPROVE")}
                    >
                      <CheckCircle2 className="w-4 h-4" />
                      <span>Approve Selected ({selectedIds.length})</span>
                    </Button>
                  </div>
                </div>
              </Card>

              {batchOutcome && (
                <Card className="p-4 space-y-3 border-brand-teal bg-surface-sand/40 text-xs">
                  <div className="flex items-center justify-between">
                    <h2 className="font-bold text-sm text-ink">
                      Last Batch Result ({batchOutcome.decision} — {batchOutcome.totalRequested} requested)
                    </h2>
                    <button
                      type="button"
                      onClick={() => setBatchOutcome(null)}
                      className="text-ink-muted hover:text-ink font-semibold cursor-pointer"
                    >
                      Dismiss
                    </button>
                  </div>
                  <div className="grid gap-3 md:grid-cols-2">
                    <div className="p-3 rounded-input bg-status-success-soft/50 border border-status-success/30 space-y-1">
                      <p className="font-bold text-status-success">
                        Succeeded ({batchOutcome.succeeded.length})
                      </p>
                      {batchOutcome.succeeded.map((s) => (
                        <p key={s.versionId} className="text-ink">
                          ✓ <strong>{s.schemeName}</strong> → {s.newVerificationState}
                        </p>
                      ))}
                    </div>
                    <div className="p-3 rounded-input bg-brand-terracotta-soft/40 border border-brand-terracotta/30 space-y-1">
                      <p className="font-bold text-brand-terracotta">
                        Blocked / Failed ({batchOutcome.failed.length})
                      </p>
                      {batchOutcome.failed.map((f) => (
                        <p key={f.versionId} className="text-brand-terracotta">
                          ✗ <strong>{f.schemeName}</strong>: {f.reason}
                        </p>
                      ))}
                    </div>
                  </div>
                </Card>
              )}

              <div className="space-y-4">
                {visibleItems.map(({ item, report }) => {
                  const versionId = item.latestVersionId!;
                  const clsBadge = getClassificationBadge(report.classification);
                  const stateBadge = getAdminVerificationBadge(
                    item.verificationState as VerificationState
                  );
                  const isSelected = selectedIds.includes(versionId);
                  const isExpanded = expandedEvidenceIds.includes(versionId);

                  return (
                    <Card
                      key={versionId}
                      className={`p-5 space-y-3 border-2 transition-colors ${
                        isSelected
                          ? "border-brand-teal bg-brand-teal/5"
                          : "border-surface-border"
                      }`}
                    >
                      <div className="flex flex-wrap items-start justify-between gap-3">
                        <div className="flex items-start gap-3">
                          <input
                            type="checkbox"
                            checked={isSelected}
                            onChange={() => toggleSelect(versionId)}
                            aria-label={`Select ${item.nameEn}`}
                            className="w-5 h-5 mt-1 accent-brand-teal cursor-pointer shrink-0"
                          />
                          <div className="space-y-1">
                            <div className="flex flex-wrap items-center gap-2">
                              <span
                                className={`text-[11px] font-bold px-2.5 py-0.5 rounded-full ${clsBadge.className}`}
                              >
                                {clsBadge.label}
                              </span>
                              <span
                                className={`text-[11px] font-bold px-2 py-0.5 rounded-full ${stateBadge.className}`}
                              >
                                {stateBadge.label}
                              </span>
                              <span className="text-xs text-ink-muted">
                                {report.jurisdictionLabel}
                              </span>
                            </div>
                            <h3 className="font-extrabold text-base text-ink">
                              {item.nameEn}
                            </h3>
                            <p className="text-xs text-ink-muted">
                              Author: <strong>{item.createdBy}</strong> · Version:{" "}
                              <strong>{item.latestVersionNo}</strong>
                            </p>
                          </div>
                        </div>

                        <div className="min-w-[160px] p-3 rounded-input bg-surface-sand/60 border border-surface-border text-right">
                          <p className="text-[11px] font-bold uppercase text-ink-muted">
                            Confidence Score
                          </p>
                          <p className="text-2xl font-extrabold text-ink">
                            {report.confidence.overallScore}
                            <span className="text-xs font-normal text-ink-muted">/100</span>
                          </p>
                          <div className="w-full h-1.5 rounded-full bg-surface-border mt-1 overflow-hidden">
                            <div
                              className="h-full bg-brand-teal"
                              style={{ width: `${report.confidence.overallScore}%` }}
                            />
                          </div>
                        </div>
                      </div>

                      <div className="p-3 rounded-input bg-surface-sand/40 border border-surface-border/70 text-xs text-ink space-y-1">
                        <p className="font-bold text-brand-teal uppercase text-[11px]">
                          AI Verification Summary
                        </p>
                        <p>{report.aiSummary}</p>
                      </div>

                      <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                        <div className="flex flex-wrap items-center gap-3 text-xs">
                          {report.sourceUrls.map((url) => (
                            <a
                              key={url}
                              href={url}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1 font-semibold text-brand-teal hover:underline"
                            >
                              <span>Official Source</span>
                              <ExternalLink className="w-3 h-3" />
                            </a>
                          ))}
                          {report.missingUnknownFields.length > 0 && (
                            <span className="px-2 py-0.5 rounded bg-brand-turmeric-soft text-[#7A4E00] font-bold">
                              UNKNOWN: {report.missingUnknownFields.join(", ")}
                            </span>
                          )}
                        </div>

                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          onClick={() => toggleEvidenceExpand(versionId)}
                        >
                          {isExpanded ? (
                            <>
                              <ChevronUp className="w-3.5 h-3.5" />
                              <span>Hide Evidence</span>
                            </>
                          ) : (
                            <>
                              <ChevronDown className="w-3.5 h-3.5" />
                              <span>View Score Reasoning & Evidence</span>
                            </>
                          )}
                        </Button>
                      </div>

                      {isExpanded && (
                        <div className="pt-3 border-t border-surface-border space-y-3 text-xs">
                          <ul className="list-disc pl-5 space-y-0.5 text-ink-muted">
                            {report.confidence.reasons.map((r, idx) => (
                              <li key={idx}>{r}</li>
                            ))}
                          </ul>
                          <div className="overflow-x-auto border border-surface-border rounded-input">
                            <table className="w-full text-left border-collapse">
                              <thead>
                                <tr className="bg-surface-sand border-b border-surface-border text-[11px] uppercase text-ink-muted">
                                  <th className="py-2 px-3">Field</th>
                                  <th className="py-2 px-3">Status</th>
                                  <th className="py-2 px-3">Extracted Value</th>
                                </tr>
                              </thead>
                              <tbody className="divide-y divide-surface-border/70">
                                {report.fieldEvidence.map((f) => (
                                  <tr key={f.fieldName}>
                                    <td className="py-2 px-3 font-bold text-ink">{f.label}</td>
                                    <td className="py-2 px-3 font-bold">{f.status}</td>
                                    <td className="py-2 px-3 text-ink-muted">
                                      {Array.isArray(f.extractedValue)
                                        ? f.extractedValue.join("; ")
                                        : f.extractedValue}
                                    </td>
                                  </tr>
                                ))}
                              </tbody>
                            </table>
                          </div>
                        </div>
                      )}
                    </Card>
                  );
                })}
              </div>
            </>
          )}
        </>
      )}
    </div>
  );
}
