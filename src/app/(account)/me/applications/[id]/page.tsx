"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import {
  AlertTriangle,
  ArrowLeft,
  Bell,
  Clock,
  Paperclip,
  PhoneCall,
  Save,
  ShieldAlert,
} from "lucide-react";
import { useAppStore } from "@/lib/store/useAppStore";
import type { ApplicationStage } from "@/types/domain";
import { formatDateShort, getLocalizedText } from "@/lib/utils/format";
import { TrustBadge } from "@/components/trust/TrustComponents";
import { Button, Card, EmptyState, Input, SelectNative } from "@/components/ui/primitives";

const REJECTION_GUIDES: Record<string, { cause: string; fix: string }> = {
  NAME_MISMATCH: {
    cause: "Name on 7/12 Extract differs from Aadhaar or Bank Passbook.",
    fix: "Submit a name-correction application at Talathi / CSC or update bank passbook spelling, then reapply.",
  },
  NPCI_NOT_SEEDED: {
    cause: "Bank account is not mapped on NPCI Aadhaar DBT mapper.",
    fix: "Visit your bank branch with Aadhaar + Passbook and submit the NPCI DBT Mapper Consent Form.",
  },
  PRE_SANCTION_MISSING: {
    cause: "Equipment was purchased before receiving Pre-Sanction letter.",
    fix: "Appeal to District Superintending Agriculture Officer with explanation, or apply in next cycle after Pre-Sanction.",
  },
  CROP_MISMATCH: {
    cause: "Sown crop in e-Pik Pahani / Girdawari does not match application crop.",
    fix: "Request Talathi / Patwari crop-inspection correction and re-submit.",
  },
};

export default function ApplicationDetailPage() {
  const params = useParams<{ id: string }>();
  const locale = useAppStore((s) => s.locale);
  const applications = useAppStore((s) => s.applications);
  const updateApplicationStage = useAppStore((s) => s.updateApplicationStage);
  const addReminder = useAppStore((s) => s.addReminder);
  const pushToast = useAppStore((s) => s.pushToast);

  const app = applications.find((a) => a.id === params.id);

  const [stage, setStage] = useState<ApplicationStage>(app?.stage ?? "APPLIED");
  const [referenceNo, setReferenceNo] = useState(app?.referenceNo ?? "");
  const [rejectionReason, setRejectionReason] = useState(
    app?.rejectionReason ?? "NPCI_NOT_SEEDED"
  );
  const [note, setNote] = useState("");
  const [proofName, setProofName] = useState(app?.proofAttachmentName ?? "");

  if (!app) {
    return (
      <EmptyState
        title="Application not found"
        body="This tracked application does not exist or was deleted."
        action={
          <Link
            href="/me/applications"
            className="min-h-[48px] px-5 py-2.5 rounded-input bg-brand-teal text-white font-semibold inline-flex items-center"
          >
            Back to Applications
          </Link>
        }
      />
    );
  }

  const handleSaveUpdate = (e: React.FormEvent) => {
    e.preventDefault();
    updateApplicationStage(
      app.id,
      stage,
      note.trim() || `Updated status to ${stage}`,
      {
        referenceNo: referenceNo.trim() || undefined,
        rejectionReason: stage === "REJECTED" ? rejectionReason : undefined,
        proofAttachmentName: proofName || undefined,
      }
    );
    setNote("");
    pushToast({
      title: "Application progress updated (Self-reported)",
      variant: "success",
    });
  };

  const guide =
    stage === "REJECTED" || app.stage === "REJECTED"
      ? REJECTION_GUIDES[rejectionReason] ?? REJECTION_GUIDES.NPCI_NOT_SEEDED
      : null;

  return (
    <div className="space-y-6">
      <Link
        href="/me/applications"
        className="inline-flex items-center gap-1.5 text-sm font-semibold text-brand-teal hover:underline"
      >
        <ArrowLeft className="w-4 h-4" />
        <span>Back to My Applications</span>
      </Link>

      {/* Header */}
      <Card className="p-6 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <TrustBadge trustClass="SELF_REPORTED" />
          <span className="text-xs font-bold px-3 py-1 rounded-full bg-brand-teal-soft text-brand-teal">
            Current Stage: {app.stage.replace("_", " ")}
          </span>
        </div>

        <h1 className="text-2xl font-extrabold text-ink">
          {getLocalizedText(app.schemeName, locale).value}
        </h1>
        <p className="text-sm text-ink-muted">
          Reference No: <strong className="text-ink">{app.referenceNo || "Not entered yet"}</strong> ·
          Last updated {formatDateShort(app.updatedAt, locale)}
        </p>

        <div className="flex flex-wrap gap-2 pt-1">
          <Link
            href={`/schemes/${app.schemeSlug}`}
            className="min-h-[42px] px-3.5 py-1.5 rounded-input border border-surface-border bg-surface-sand text-xs font-bold inline-flex items-center"
          >
            Open Scheme Details
          </Link>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => {
              const due = new Date(Date.now() + 7 * 86400000).toISOString().slice(0, 10);
              addReminder({
                title: `Follow up on ${app.schemeName.en} (${app.referenceNo || "no ref"})`,
                schemeId: app.schemeId,
                schemeName: app.schemeName.en,
                dueDate: due,
                type: "FOLLOW_UP",
                channel: "IN_APP",
                completed: false,
              });
              pushToast({
                title: "7-day follow-up reminder created",
                variant: "success",
              });
            }}
          >
            <Bell className="w-4 h-4 text-brand-teal" />
            <span>Remind Me in 7 Days</span>
          </Button>
        </div>
      </Card>

      {/* Update Form & Rejection/Escalation Helper */}
      <div className="grid gap-6 lg:grid-cols-2">
        <Card className="p-6 space-y-4">
          <h2 className="text-lg font-extrabold text-ink">Update Status & Notes</h2>
          <form onSubmit={handleSaveUpdate} className="space-y-4">
            <div>
              <label htmlFor="det-stage" className="block text-sm font-semibold mb-1">
                Stage (Self-reported)
              </label>
              <SelectNative
                id="det-stage"
                value={stage}
                onChange={(e) => setStage(e.target.value as ApplicationStage)}
              >
                <option value="SCHEDULED">Scheduled / Planned</option>
                <option value="APPLIED">Applied</option>
                <option value="UNDER_PROCESS">Under Process</option>
                <option value="APPROVED">Approved</option>
                <option value="REJECTED">Rejected</option>
                <option value="COMPLETED">Completed / Paid</option>
              </SelectNative>
            </div>

            {stage === "REJECTED" && (
              <div>
                <label htmlFor="det-rej" className="block text-sm font-semibold mb-1">
                  Reason Shown on Portal / Told by Officer
                </label>
                <SelectNative
                  id="det-rej"
                  value={rejectionReason}
                  onChange={(e) => setRejectionReason(e.target.value)}
                >
                  <option value="NPCI_NOT_SEEDED">Bank NPCI / Aadhaar seeding missing</option>
                  <option value="NAME_MISMATCH">Name mismatch between 7/12 & bank/Aadhaar</option>
                  <option value="PRE_SANCTION_MISSING">Purchased equipment before Pre-Sanction</option>
                  <option value="CROP_MISMATCH">Crop / e-Pik Pahani mismatch</option>
                </SelectNative>
              </div>
            )}

            <div>
              <label htmlFor="det-ref" className="block text-sm font-semibold mb-1">
                Application / Receipt Number
              </label>
              <Input
                id="det-ref"
                value={referenceNo}
                onChange={(e) => setReferenceNo(e.target.value)}
                placeholder="Enter official receipt ID"
              />
            </div>

            <div>
              <label htmlFor="det-note" className="block text-sm font-semibold mb-1">
                Log Update Note
              </label>
              <Input
                id="det-note"
                value={note}
                onChange={(e) => setNote(e.target.value)}
                placeholder="e.g. Checked status on MahaDBT, pending Taluka verification"
              />
            </div>

            <div>
              <label htmlFor="det-proof" className="block text-sm font-semibold mb-1">
                Attach Proof Photo / Receipt Slip
              </label>
              <div className="flex items-center gap-3">
                <input
                  id="det-proof"
                  type="file"
                  accept="image/*,.pdf"
                  onChange={(e) => setProofName(e.target.files?.[0]?.name ?? proofName)}
                  className="text-sm text-ink-muted"
                />
              </div>
              {proofName && (
                <p className="text-xs font-semibold text-brand-teal mt-1 flex items-center gap-1">
                  <Paperclip className="w-3.5 h-3.5" />
                  Attached: {proofName}
                </p>
              )}
            </div>

            <Button type="submit" variant="primary" className="w-full">
              <Save className="w-4 h-4" />
              <span>Save Status Update</span>
            </Button>
          </form>
        </Card>

        <div className="space-y-6">
          {/* Rejection Helper */}
          {guide && (
            <Card className="p-6 border-2 border-brand-terracotta bg-brand-terracotta-soft/30 space-y-3">
              <div className="flex items-center gap-2 text-brand-terracotta font-bold">
                <ShieldAlert className="w-5 h-5" />
                <h2>Rejection Helper — How to Fix & Reapply</h2>
              </div>
              <p className="text-sm text-ink">
                <strong>Likely Cause:</strong> {guide.cause}
              </p>
              <p className="text-sm text-ink">
                <strong>Next Step to Correct:</strong> {guide.fix}
              </p>
            </Card>
          )}

          {/* Escalation Guidance */}
          <Card className="p-6 space-y-3 bg-brand-turmeric-soft/30 border-brand-turmeric/60">
            <div className="flex items-center gap-2 font-bold text-ink">
              <AlertTriangle className="w-5 h-5 text-[#8C5A00]" />
              <h2>Pending Over 30–45 Days? Escalation Guide</h2>
            </div>
            <ol className="list-decimal pl-5 text-sm text-ink-muted space-y-1.5">
              <li>Check your status directly on the official portal using your reference number.</li>
              <li>Verify with your bank that NPCI Aadhaar DBT mapper is active.</li>
              <li>Take a printout of your receipt to the Taluka / Block Agriculture Officer.</li>
              <li>
                Call Kisan Call Centre (<strong className="text-ink">1800-180-1551</strong>) or lodge a grievance on{" "}
                <strong className="text-ink">pgportal.gov.in</strong>.
              </li>
            </ol>
            <Link
              href="/help"
              className="inline-flex items-center gap-1.5 text-xs font-bold text-brand-teal hover:underline pt-1"
            >
              <PhoneCall className="w-3.5 h-3.5" />
              <span>Open Help & Official Helplines</span>
            </Link>
          </Card>

          {/* Timeline */}
          <Card className="p-6 space-y-4">
            <h2 className="text-lg font-extrabold text-ink flex items-center gap-2">
              <Clock className="w-5 h-5 text-brand-teal" />
              Application History Timeline
            </h2>
            <ol className="space-y-3 border-l-2 border-brand-teal/40 pl-4">
              {app.events.map((ev) => (
                <li key={ev.id} className="space-y-0.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-xs font-bold px-2 py-0.5 rounded bg-brand-teal-soft text-brand-teal">
                      {ev.toStage.replace("_", " ")}
                    </span>
                    <span className="text-xs text-ink-subtle">
                      {formatDateShort(ev.createdAt, locale)}
                    </span>
                  </div>
                  <p className="text-sm text-ink">{ev.note}</p>
                </li>
              ))}
            </ol>
          </Card>
        </div>
      </div>
    </div>
  );
}
