"use client";

import React, { useState } from "react";
import * as Dialog from "@radix-ui/react-dialog";
import { Flag, X } from "lucide-react";
import { adminClient } from "@/lib/api/adminClient";
import { useAppStore } from "@/lib/store/useAppStore";
import type { AdminErrorReport } from "@/types/domain";
import { Button, Input, SelectNative } from "@/components/ui/primitives";

export function ReportErrorModal({
  schemeId,
  schemeSlug,
  schemeName,
  defaultCategory = "OUTDATED_DEADLINE",
  triggerLabel = "Report an Error",
}: {
  schemeId?: string;
  schemeSlug?: string;
  schemeName?: string;
  defaultCategory?: AdminErrorReport["category"];
  triggerLabel?: string;
}) {
  const [open, setOpen] = useState(false);
  const [category, setCategory] = useState<AdminErrorReport["category"]>(defaultCategory);
  const [description, setDescription] = useState("");
  const [suspiciousUrl, setSuspiciousUrl] = useState("");
  const [reporter, setReporter] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const pushToast = useAppStore((s) => s.pushToast);
  const backendDatabaseStatus = useAppStore((s) => s.backendDatabaseStatus);
  const dbUnavailable =
    backendDatabaseStatus === "NOT_CONFIGURED" ||
    backendDatabaseStatus === "UNAVAILABLE";

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!description.trim() || submitting || dbUnavailable) return;
    setSubmitting(true);
    try {
      await adminClient.submitPublicReport({
        schemeId,
        schemeSlug,
        schemeName,
        category,
        description: description.trim(),
        suspiciousUrl: suspiciousUrl.trim() || undefined,
        reportedBy: reporter.trim() || "Anonymous Farmer",
      });
      pushToast({
        title: "Report sent to Steward Review Queue",
        description: "Thank you for helping keep KisanSetu accurate and safe.",
        variant: "success",
      });
      setDescription("");
      setSuspiciousUrl("");
      setOpen(false);
    } catch (err) {
      pushToast({
        title: "Could not submit error report",
        description: err instanceof Error ? err.message : "Backend API unavailable.",
        variant: "error",
      });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Dialog.Root open={open} onOpenChange={setOpen}>
      <Dialog.Trigger asChild>
        <Button type="button" variant="outline" size="sm">
          <Flag className="w-4 h-4 text-brand-terracotta" />
          <span>{triggerLabel}</span>
        </Button>
      </Dialog.Trigger>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 bg-black/50 z-50" />
        <Dialog.Content className="fixed left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 z-50 w-[92vw] max-w-lg bg-surface-white rounded-card border border-surface-border shadow-elevated p-6 space-y-4">
          <div className="flex items-start justify-between gap-2">
            <div>
              <Dialog.Title className="text-lg font-bold text-ink">
                Report an Error or Suspicious Site
              </Dialog.Title>
              {schemeName && (
                <p className="text-xs text-ink-muted mt-0.5">Scheme: {schemeName}</p>
              )}
            </div>
            <Dialog.Close asChild>
              <button
                type="button"
                aria-label="Close modal"
                className="p-2 rounded-input hover:bg-surface-muted"
              >
                <X className="w-5 h-5" />
              </button>
            </Dialog.Close>
          </div>

          <form onSubmit={handleSubmit} className="space-y-4">
            {dbUnavailable && (
              <div className="p-3 rounded-input bg-surface-sand border border-surface-border text-xs text-ink-muted">
                <strong className="text-ink">Preview Mode:</strong> Submitting reports
                to the Steward Review Queue activates once the backend registry is connected.
              </div>
            )}
            <div>
              <label htmlFor="report-cat" className="block text-sm font-semibold mb-1.5">
                Issue Category
              </label>
              <SelectNative
                id="report-cat"
                value={category}
                onChange={(e) => setCategory(e.target.value as AdminErrorReport["category"])}
              >
                <option value="OUTDATED_DEADLINE">Outdated deadline or closed portal</option>
                <option value="WRONG_ELIGIBILITY">Incorrect eligibility rule or subsidy rate</option>
                <option value="BROKEN_LINK">Broken official website link</option>
                <option value="SUSPICIOUS_SITE">Suspicious / Fake website or agent fee scam</option>
                <option value="TRANSLATION_ISSUE">Hindi / Marathi translation error</option>
              </SelectNative>
            </div>

            {category === "SUSPICIOUS_SITE" && (
              <div>
                <label htmlFor="suspicious-url" className="block text-sm font-semibold mb-1.5">
                  Suspicious Website / WhatsApp Link (optional)
                </label>
                <Input
                  id="suspicious-url"
                  placeholder="https://..."
                  value={suspiciousUrl}
                  onChange={(e) => setSuspiciousUrl(e.target.value)}
                />
              </div>
            )}

            <div>
              <label htmlFor="report-desc" className="block text-sm font-semibold mb-1.5">
                What did you observe?
              </label>
              <textarea
                id="report-desc"
                required
                rows={3}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Describe what needs correction or the district/portal issue..."
                className="w-full p-3 rounded-input bg-surface-white border border-surface-border text-ink text-base focus:border-brand-teal"
              />
            </div>

            <div>
              <label htmlFor="report-by" className="block text-sm font-semibold mb-1.5">
                Your Name / District (optional)
              </label>
              <Input
                id="report-by"
                placeholder="e.g. Ramesh, Pune"
                value={reporter}
                onChange={(e) => setReporter(e.target.value)}
              />
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <Dialog.Close asChild>
                <Button type="button" variant="outline">
                  Cancel
                </Button>
              </Dialog.Close>
              <Button type="submit" variant="primary" disabled={submitting || dbUnavailable}>
                {submitting ? "Submitting..." : "Submit to Steward Queue"}
              </Button>
            </div>
          </form>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
