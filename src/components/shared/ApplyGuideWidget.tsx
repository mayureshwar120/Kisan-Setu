"use client";

import React, { useState } from "react";
import { useRouter } from "next/navigation";
import * as Dialog from "@radix-ui/react-dialog";
import {
  Building2,
  CheckCircle2,
  Globe,
  PhoneCall,
  X,
} from "lucide-react";
import type { Scheme } from "@/types/domain";
import { useAppStore } from "@/lib/store/useAppStore";
import { getLocalizedText } from "@/lib/utils/format";
import { Button, Card, Input } from "@/components/ui/primitives";
import {
  ExternalOfficialLink,
  FraudWarningBanner,
} from "@/components/trust/TrustComponents";

export function ApplyGuideWidget({ scheme }: { scheme: Scheme }) {
  const locale = useAppStore((s) => s.locale);
  const isAuthenticated = useAppStore((s) => s.isAuthenticated);
  const addTrackedApplication = useAppStore((s) => s.addTrackedApplication);
  const openAuthPrompt = useAppStore((s) => s.openAuthPrompt);
  const pushToast = useAppStore((s) => s.pushToast);
  const router = useRouter();

  const [trackOpen, setTrackOpen] = useState(false);
  const [referenceNo, setReferenceNo] = useState("");
  const [appliedOn, setAppliedOn] = useState(new Date().toISOString().slice(0, 10));
  const [notes, setNotes] = useState("");
  const [createdAppId, setCreatedAppId] = useState<string | null>(null);

  const onlineSteps = scheme.applicationSteps.filter((s) => s.track === "ONLINE");
  const offlineSteps = scheme.applicationSteps.filter((s) => s.track === "OFFLINE");

  const handleLogApplication = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isAuthenticated) {
      setTrackOpen(false);
      openAuthPrompt(
        "Sign in to save your application reference number and track updates across devices."
      );
      return;
    }
    const id = await addTrackedApplication({
      schemeId: scheme.id,
      schemeSlug: scheme.slug,
      schemeName: scheme.name,
      stage: "APPLIED",
      referenceNo: referenceNo.trim() || undefined,
      appliedOn,
      nextAction: "Check portal or SMS update in 14 days",
      notes: notes.trim() || "Submitted on official portal / CSC.",
    });
    if (id) {
      setCreatedAppId(id);
      pushToast({
        title: "Application added to My Applications (Self-reported)",
        variant: "success",
      });
    }
  };

  return (
    <div className="space-y-6">
      <FraudWarningBanner />

      <div className="grid gap-6 lg:grid-cols-2">
        {/* Online Track */}
        <Card className="p-5 space-y-4">
          <div className="flex items-center gap-2">
            <div className="w-9 h-9 rounded-full bg-brand-teal-soft text-brand-teal flex items-center justify-center">
              <Globe className="w-5 h-5" />
            </div>
            <div>
              <h3 className="font-bold text-lg text-ink">Online Application Track</h3>
              <p className="text-xs text-ink-muted">Apply directly on verified official portal</p>
            </div>
          </div>

          {onlineSteps.length > 0 ? (
            <ol className="space-y-3">
              {onlineSteps.map((step) => (
                <li
                  key={`on-${step.position}`}
                  className="p-3.5 rounded-input bg-surface-sand/60 border border-surface-border flex gap-3"
                >
                  <span className="w-7 h-7 rounded-full bg-brand-teal text-white text-sm font-bold flex items-center justify-center shrink-0">
                    {step.position}
                  </span>
                  <div className="space-y-1">
                    <p className="font-bold text-ink text-sm sm:text-base">
                      {getLocalizedText(step.title, locale).value}
                    </p>
                    <p className="text-sm text-ink-muted">
                      {getLocalizedText(step.description, locale).value}
                    </p>
                  </div>
                </li>
              ))}
            </ol>
          ) : (
            <p className="text-sm text-ink-muted">
              This scheme is primarily processed offline via your local Agriculture Office or Bank branch.
            </p>
          )}

          <div className="pt-2">
            <ExternalOfficialLink
              url={scheme.officialPortalUrl}
              label={`Open Official Portal (${scheme.officialDomain})`}
            />
          </div>
        </Card>

        {/* Offline / Assisted Track */}
        <Card className="p-5 space-y-4">
          <div className="flex items-center gap-2">
            <div className="w-9 h-9 rounded-full bg-brand-turmeric-soft text-[#8C5A00] flex items-center justify-center">
              <Building2 className="w-5 h-5" />
            </div>
            <div>
              <h3 className="font-bold text-lg text-ink">Offline & In-Person Track</h3>
              <p className="text-xs text-ink-muted">CSC, KVK, Talathi, or Block Agriculture Office</p>
            </div>
          </div>

          {offlineSteps.length > 0 ? (
            <ol className="space-y-3">
              {offlineSteps.map((step) => (
                <li
                  key={`off-${step.position}`}
                  className="p-3.5 rounded-input bg-surface-sand/60 border border-surface-border flex gap-3"
                >
                  <span className="w-7 h-7 rounded-full bg-brand-turmeric text-ink text-sm font-bold flex items-center justify-center shrink-0">
                    {step.position}
                  </span>
                  <div className="space-y-1">
                    <p className="font-bold text-ink text-sm sm:text-base">
                      {getLocalizedText(step.title, locale).value}
                    </p>
                    <p className="text-sm text-ink-muted">
                      {getLocalizedText(step.description, locale).value}
                    </p>
                    {step.officeHint && (
                      <p className="text-xs font-semibold text-brand-teal">
                        Where: {getLocalizedText(step.officeHint, locale).value}
                      </p>
                    )}
                  </div>
                </li>
              ))}
            </ol>
          ) : (
            <p className="text-sm text-ink-muted">
              Visit your nearest Common Service Centre (CSC) or Block Agriculture Office with your document checklist.
            </p>
          )}

          {scheme.facilitationCenters && scheme.facilitationCenters.length > 0 && (
            <div className="p-3.5 rounded-input bg-brand-teal-soft/50 border border-brand-teal/20 space-y-1">
              <p className="text-xs font-bold text-brand-teal uppercase">
                Verified Facilitation Center
              </p>
              {scheme.facilitationCenters.map((fc, i) => (
                <div key={i} className="text-sm">
                  <p className="font-bold text-ink">{fc.name}</p>
                  <p className="text-ink-muted text-xs">{fc.address}</p>
                  {fc.helpline && (
                    <p className="text-xs font-semibold text-brand-teal flex items-center gap-1 mt-0.5">
                      <PhoneCall className="w-3.5 h-3.5" />
                      {fc.helpline} (verified {fc.verifiedAt})
                    </p>
                  )}
                </div>
              ))}
            </div>
          )}
        </Card>
      </div>

      {/* I Have Applied Action Card */}
      <Card className="p-5 sm:p-6 bg-brand-teal text-white border-none flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h3 className="text-lg font-extrabold">Already submitted on the official portal or CSC?</h3>
          <p className="text-sm text-white/85 mt-1">
            Save your reference number and date in KisanSetu so you can track progress and set follow-up reminders.
          </p>
        </div>

        <Dialog.Root
          open={trackOpen}
          onOpenChange={(open) => {
            if (open && !isAuthenticated) {
              openAuthPrompt(
                "Sign in to save your application reference number and track updates across devices."
              );
              return;
            }
            setTrackOpen(open);
          }}
        >
          <Dialog.Trigger asChild>
            <Button type="button" variant="accent" size="lg" className="shrink-0">
              <CheckCircle2 className="w-5 h-5" />
              <span>I Have Applied</span>
            </Button>
          </Dialog.Trigger>
          <Dialog.Portal>
            <Dialog.Overlay className="fixed inset-0 bg-black/50 z-50" />
            <Dialog.Content className="fixed left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 z-50 w-[92vw] max-w-lg bg-surface-white rounded-card border border-surface-border shadow-elevated p-6 space-y-4">
              <div className="flex items-start justify-between">
                <Dialog.Title className="text-lg font-bold text-ink">
                  Set Up Application Tracking (Self-reported)
                </Dialog.Title>
                <Dialog.Close asChild>
                  <button
                    type="button"
                    aria-label="Close"
                    className="p-2 rounded-input hover:bg-surface-muted"
                  >
                    <X className="w-5 h-5" />
                  </button>
                </Dialog.Close>
              </div>

              {createdAppId ? (
                <div className="space-y-4">
                  <div className="p-4 rounded-input bg-trust-verified-bg border border-trust-verified-border">
                    <p className="font-bold text-trust-verified-fg">
                      Application saved to your tracker!
                    </p>
                    <p className="text-sm text-ink-muted mt-1">
                      Remember: this status is self-reported by you for personal tracking. Check the official portal for official status updates.
                    </p>
                  </div>
                  <div className="flex flex-wrap gap-2 justify-end">
                    <Button
                      type="button"
                      variant="outline"
                      onClick={() => {
                        setCreatedAppId(null);
                        setTrackOpen(false);
                      }}
                    >
                      Stay Here
                    </Button>
                    <Button
                      type="button"
                      variant="primary"
                      onClick={() => router.push(`/me/applications/${createdAppId}`)}
                    >
                      Open Application Tracker
                    </Button>
                  </div>
                </div>
              ) : (
                <form onSubmit={handleLogApplication} className="space-y-4">
                  <div>
                    <label htmlFor="ref-no" className="block text-sm font-semibold mb-1.5">
                      Application / Receipt Reference Number
                    </label>
                    <Input
                      id="ref-no"
                      placeholder="e.g. MH-DBT-2026-991042"
                      value={referenceNo}
                      onChange={(e) => setReferenceNo(e.target.value)}
                    />
                  </div>
                  <div>
                    <label htmlFor="applied-date" className="block text-sm font-semibold mb-1.5">
                      Date Applied
                    </label>
                    <Input
                      id="applied-date"
                      type="date"
                      value={appliedOn}
                      onChange={(e) => setAppliedOn(e.target.value)}
                    />
                  </div>
                  <div>
                    <label htmlFor="app-notes" className="block text-sm font-semibold mb-1.5">
                      Notes (e.g. CSC center name or officer met)
                    </label>
                    <Input
                      id="app-notes"
                      placeholder="Applied at Pune CSC, receipt stored safely"
                      value={notes}
                      onChange={(e) => setNotes(e.target.value)}
                    />
                  </div>
                  <div className="flex justify-end gap-2 pt-2">
                    <Dialog.Close asChild>
                      <Button type="button" variant="outline">
                        Cancel
                      </Button>
                    </Dialog.Close>
                    <Button type="submit" variant="primary">
                      Save Application Progress
                    </Button>
                  </div>
                </form>
              )}
            </Dialog.Content>
          </Dialog.Portal>
        </Dialog.Root>
      </Card>
    </div>
  );
}
