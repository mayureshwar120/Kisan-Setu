"use client";

import React, { useState } from "react";
import Link from "next/link";
import * as Dialog from "@radix-ui/react-dialog";
import {
  ArrowRight,
  Calendar,
  ClipboardList,
  Paperclip,
  Plus,
  X,
} from "lucide-react";
import { useAppStore } from "@/lib/store/useAppStore";
import { useSchemesQuery } from "@/lib/api/queries";
import type { ApplicationStage } from "@/types/domain";
import { formatDateShort, getLocalizedText } from "@/lib/utils/format";
import { TrustBadge } from "@/components/trust/TrustComponents";
import { Button, Card, EmptyState, Input, SelectNative } from "@/components/ui/primitives";

const STAGES: { key: ApplicationStage; label: string }[] = [
  { key: "SCHEDULED", label: "Scheduled / Planned" },
  { key: "APPLIED", label: "Applied" },
  { key: "UNDER_PROCESS", label: "Under Process" },
  { key: "APPROVED", label: "Approved" },
  { key: "REJECTED", label: "Rejected" },
  { key: "COMPLETED", label: "Completed / Paid" },
];

export default function ApplicationsBoardPage() {
  const locale = useAppStore((s) => s.locale);
  const applications = useAppStore((s) => s.applications);
  const addTrackedApplication = useAppStore((s) => s.addTrackedApplication);
  const pushToast = useAppStore((s) => s.pushToast);

  const { data: schemesData } = useSchemesQuery({
    verification: "VERIFIED_ONLY",
    limit: 50,
  });
  const verifiedSchemes = schemesData?.items ?? [];

  const [stageFilter, setStageFilter] = useState<ApplicationStage | "ALL">("ALL");
  const [addOpen, setAddOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const [newSchemeId, setNewSchemeId] = useState("");
  const effectiveSchemeId = newSchemeId || verifiedSchemes[0]?.id || "";
  const [newStage, setNewStage] = useState<ApplicationStage>("APPLIED");
  const [newRef, setNewRef] = useState("");
  const [newDate, setNewDate] = useState(new Date().toISOString().slice(0, 10));
  const [newNextAction, setNewNextAction] = useState("Follow up on portal in 14 days");
  const [newProofName, setNewProofName] = useState("");

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting) return;
    const scheme = verifiedSchemes.find((s) => s.id === effectiveSchemeId);
    if (!scheme) return;
    setSubmitting(true);
    try {
      const createdId = await addTrackedApplication({
        schemeId: scheme.id,
        schemeSlug: scheme.slug,
        schemeName: scheme.name,
        stage: newStage,
        referenceNo: newRef.trim() || undefined,
        appliedOn: newDate,
        nextAction: newNextAction.trim() || "Check portal status",
        proofAttachmentName: newProofName || undefined,
      });
      if (createdId) {
        pushToast({
          title: "Application added (Self-reported)",
          variant: "success",
        });
        setNewRef("");
        setNewProofName("");
        setAddOpen(false);
      }
    } finally {
      setSubmitting(false);
    }
  };

  const visibleApps =
    stageFilter === "ALL"
      ? applications
      : applications.filter((a) => a.stage === stageFilter);

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <div className="flex flex-wrap items-center gap-2 mb-1">
            <h1 className="text-2xl sm:text-3xl font-extrabold text-ink">
              My Applications Board
            </h1>
            <TrustBadge trustClass="SELF_REPORTED" />
          </div>
          <p className="text-sm text-ink-muted">
            All stages, reference numbers, and dates here are self-reported by you for personal tracking — not live government portal status.
          </p>
        </div>

        <Dialog.Root open={addOpen} onOpenChange={setAddOpen}>
          <Dialog.Trigger asChild>
            <Button type="button" variant="primary" className="shrink-0">
              <Plus className="w-4 h-4" />
              <span>Log Application</span>
            </Button>
          </Dialog.Trigger>
          <Dialog.Portal>
            <Dialog.Overlay className="fixed inset-0 bg-black/50 z-50" />
            <Dialog.Content className="fixed left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 z-50 w-[92vw] max-w-lg bg-surface-white rounded-card border border-surface-border shadow-elevated p-6 space-y-4">
              <div className="flex items-center justify-between">
                <Dialog.Title className="text-lg font-bold">
                  Log New Application (Self-reported)
                </Dialog.Title>
                <Dialog.Close asChild>
                  <button type="button" aria-label="Close" className="p-2 rounded-input hover:bg-surface-muted">
                    <X className="w-5 h-5" />
                  </button>
                </Dialog.Close>
              </div>
              <form onSubmit={handleCreate} className="space-y-3.5">
                <div>
                  <label htmlFor="new-app-sch" className="block text-sm font-semibold mb-1">
                    Scheme
                  </label>
                  <SelectNative
                    id="new-app-sch"
                    value={effectiveSchemeId}
                    onChange={(e) => setNewSchemeId(e.target.value)}
                  >
                    {verifiedSchemes.length === 0 ? (
                      <option value="">No verified schemes available</option>
                    ) : (
                      verifiedSchemes.map((s) => (
                        <option key={s.id} value={s.id}>
                          {getLocalizedText(s.name, locale).value}
                        </option>
                      ))
                    )}
                  </SelectNative>
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label htmlFor="new-app-stg" className="block text-sm font-semibold mb-1">
                      Current Stage
                    </label>
                    <SelectNative
                      id="new-app-stg"
                      value={newStage}
                      onChange={(e) => setNewStage(e.target.value as ApplicationStage)}
                    >
                      {STAGES.map((st) => (
                        <option key={st.key} value={st.key}>
                          {st.label}
                        </option>
                      ))}
                    </SelectNative>
                  </div>
                  <div>
                    <label htmlFor="new-app-dt" className="block text-sm font-semibold mb-1">
                      Date
                    </label>
                    <Input
                      id="new-app-dt"
                      type="date"
                      value={newDate}
                      onChange={(e) => setNewDate(e.target.value)}
                    />
                  </div>
                </div>
                <div>
                  <label htmlFor="new-app-ref" className="block text-sm font-semibold mb-1">
                    Reference / Receipt Number
                  </label>
                  <Input
                    id="new-app-ref"
                    placeholder="e.g. MH-2026-55412"
                    value={newRef}
                    onChange={(e) => setNewRef(e.target.value)}
                  />
                </div>
                <div>
                  <label htmlFor="new-app-next" className="block text-sm font-semibold mb-1">
                    Next Action
                  </label>
                  <Input
                    id="new-app-next"
                    value={newNextAction}
                    onChange={(e) => setNewNextAction(e.target.value)}
                  />
                </div>
                <div>
                  <label htmlFor="new-app-proof" className="block text-sm font-semibold mb-1">
                    Attach Proof Receipt Photo (optional)
                  </label>
                  <input
                    id="new-app-proof"
                    type="file"
                    accept="image/*,.pdf"
                    onChange={(e) =>
                      setNewProofName(e.target.files?.[0]?.name ?? "")
                    }
                    className="block w-full text-sm text-ink-muted"
                  />
                </div>
                <div className="flex justify-end gap-2 pt-2">
                  <Dialog.Close asChild>
                    <Button type="button" variant="outline">
                      Cancel
                    </Button>
                  </Dialog.Close>
                  <Button
                    type="submit"
                    variant="primary"
                    disabled={submitting || !effectiveSchemeId}
                  >
                    {submitting ? "Saving..." : "Save to Board"}
                  </Button>
                </div>
              </form>
            </Dialog.Content>
          </Dialog.Portal>
        </Dialog.Root>
      </div>

      {/* Stage Filter Strip */}
      <div className="flex items-center gap-2 overflow-x-auto pb-1">
        <button
          type="button"
          onClick={() => setStageFilter("ALL")}
          className={`min-h-[44px] px-3.5 py-1.5 rounded-full border text-xs sm:text-sm font-bold whitespace-nowrap cursor-pointer ${
            stageFilter === "ALL"
              ? "bg-brand-teal text-white border-brand-teal"
              : "bg-surface-white text-ink border-surface-border"
          }`}
        >
          All Stages ({applications.length})
        </button>
        {STAGES.map((st) => {
          const count = applications.filter((a) => a.stage === st.key).length;
          return (
            <button
              key={st.key}
              type="button"
              onClick={() => setStageFilter(st.key)}
              className={`min-h-[44px] px-3.5 py-1.5 rounded-full border text-xs sm:text-sm font-bold whitespace-nowrap cursor-pointer ${
                stageFilter === st.key
                  ? "bg-brand-teal text-white border-brand-teal"
                  : "bg-surface-white text-ink border-surface-border"
              }`}
            >
              {st.label} ({count})
            </button>
          );
        })}
      </div>

      {/* Application Cards */}
      {visibleApps.length === 0 ? (
        <EmptyState
          title="No applications in this stage"
          body="Log an application after applying on an official portal or CSC, or add a scheme to plan."
        />
      ) : (
        <div className="grid gap-4 md:grid-cols-2">
          {visibleApps.map((app) => (
            <Card key={app.id} className="p-5 flex flex-col justify-between gap-4">
              <div className="space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="px-2.5 py-1 rounded-full text-xs font-bold bg-brand-teal-soft text-brand-teal">
                    {STAGES.find((s) => s.key === app.stage)?.label ?? app.stage}
                  </span>
                  <TrustBadge trustClass="SELF_REPORTED" />
                </div>

                <Link href={`/me/applications/${app.id}`}>
                  <h2 className="text-lg font-extrabold text-ink hover:text-brand-teal">
                    {getLocalizedText(app.schemeName, locale).value}
                  </h2>
                </Link>

                <div className="text-xs sm:text-sm text-ink-muted space-y-1">
                  {app.referenceNo && (
                    <p>
                      <strong className="text-ink">Ref No:</strong> {app.referenceNo}
                    </p>
                  )}
                  {app.appliedOn && (
                    <p className="flex items-center gap-1">
                      <Calendar className="w-3.5 h-3.5" />
                      <span>Applied: {formatDateShort(app.appliedOn, locale)}</span>
                    </p>
                  )}
                  <p>
                    <strong className="text-ink">Next action:</strong> {app.nextAction}
                  </p>
                  {app.proofAttachmentName && (
                    <p className="flex items-center gap-1 text-brand-teal font-semibold">
                      <Paperclip className="w-3.5 h-3.5" />
                      <span>Receipt attached: {app.proofAttachmentName}</span>
                    </p>
                  )}
                </div>
              </div>

              <div className="pt-3 border-t border-surface-border flex items-center justify-between gap-2">
                <span className="text-xs text-ink-subtle flex items-center gap-1">
                  <ClipboardList className="w-3.5 h-3.5" />
                  {app.events.length} timeline event{app.events.length > 1 ? "s" : ""}
                </span>
                <Link
                  href={`/me/applications/${app.id}`}
                  className="min-h-[44px] px-4 py-2 rounded-input bg-brand-teal-soft text-brand-teal font-semibold text-sm hover:bg-brand-teal hover:text-white inline-flex items-center gap-1.5 transition-colors"
                >
                  <span>Update & Timeline</span>
                  <ArrowRight className="w-4 h-4" />
                </Link>
              </div>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
