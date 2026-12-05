"use client";

import React, { useState } from "react";
import * as Dialog from "@radix-ui/react-dialog";
import {
  AlertTriangle,
  Calculator,
  ChevronDown,
  ChevronUp,
  ExternalLink,
  Gauge,
  Info,
  PencilLine,
  Radio,
  ShieldAlert,
  ShieldCheck,
  X,
} from "lucide-react";
import { useTranslations } from "next-intl";
import type { SourceCitation, TrustClass, VerificationState } from "@/types/domain";
import { cn, formatDateShort } from "@/lib/utils/format";
import { isAllowlistedOfficialUrl } from "@/config/allowlist";
import { useAppStore } from "@/lib/store/useAppStore";
import { Button } from "@/components/ui/primitives";

export function TrustBadge({
  trustClass,
  label,
  date,
  sourceName,
  className,
}: {
  trustClass: TrustClass;
  label?: string;
  date?: string;
  sourceName?: string;
  className?: string;
}) {
  const t = useTranslations("trust");
  const locale = useAppStore((s) => s.locale);

  const config: Record<
    TrustClass,
    { bg: string; fg: string; border: string; icon: React.ReactNode; defaultLabel: string }
  > = {
    VERIFIED: {
      bg: "bg-trust-verified-bg",
      fg: "text-trust-verified-fg",
      border: "border-trust-verified-border",
      icon: <ShieldCheck className="w-4 h-4 shrink-0" aria-hidden="true" />,
      defaultLabel: t("verified"),
    },
    PRELIMINARY: {
      bg: "bg-trust-preliminary-bg",
      fg: "text-trust-preliminary-fg",
      border: "border-trust-preliminary-border",
      icon: <Gauge className="w-4 h-4 shrink-0" aria-hidden="true" />,
      defaultLabel: t("preliminary"),
    },
    ESTIMATE: {
      bg: "bg-trust-estimate-bg",
      fg: "text-trust-estimate-fg",
      border: "border-trust-estimate-border",
      icon: <Calculator className="w-4 h-4 shrink-0" aria-hidden="true" />,
      defaultLabel: t("estimate"),
    },
    SELF_REPORTED: {
      bg: "bg-trust-self-bg",
      fg: "text-trust-self-fg",
      border: "border-trust-self-border",
      icon: <PencilLine className="w-4 h-4 shrink-0" aria-hidden="true" />,
      defaultLabel: t("selfReported"),
    },
    LIVE_CONFIRMED: {
      bg: "bg-trust-live-bg",
      fg: "text-trust-live-fg",
      border: "border-trust-live-border",
      icon: <Radio className="w-4 h-4 shrink-0" aria-hidden="true" />,
      defaultLabel: t("liveConfirmed"),
    },
  };

  const c = config[trustClass];
  const parts = [label ?? c.defaultLabel];
  if (sourceName) parts.push(sourceName);
  if (date) parts.push(formatDateShort(date, locale));

  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full border text-xs font-semibold leading-tight",
        c.bg,
        c.fg,
        c.border,
        className
      )}
    >
      {c.icon}
      <span>{parts.join(" · ")}</span>
    </span>
  );
}

export function TrustLegend({ compact = false }: { compact?: boolean }) {
  const t = useTranslations("trust");
  const classes: { cls: TrustClass; desc: string }[] = [
    {
      cls: "VERIFIED",
      desc: "Checked by two stewards against an official gazette, guideline, or portal with date.",
    },
    {
      cls: "PRELIMINARY",
      desc: "Rule-matching based on your answers. Final eligibility is always decided by the department.",
    },
    {
      cls: "ESTIMATE",
      desc: "Calculated from verified formulas and assumptions — not a guaranteed payout.",
    },
    {
      cls: "SELF_REPORTED",
      desc: "Status and dates you enter yourself while tracking applications or documents.",
    },
    {
      cls: "LIVE_CONFIRMED",
      desc: "Fetched directly from an authorized government API with timestamp (Phase 3+).",
    },
  ];

  return (
    <div className="bg-surface-white border border-surface-border rounded-card p-4 sm:p-5">
      <div className="flex items-center gap-2 mb-3">
        <Info className="w-5 h-5 text-brand-teal shrink-0" />
        <h3 className="font-bold text-base text-ink">{t("legendTitle")}</h3>
      </div>
      <div className={cn("grid gap-3", compact ? "sm:grid-cols-2 lg:grid-cols-5" : "sm:grid-cols-2 lg:grid-cols-3")}>
        {classes.map((item) => (
          <div key={item.cls} className="p-3 rounded-input bg-surface-sand/60 border border-surface-border/70">
            <TrustBadge trustClass={item.cls} className="mb-2" />
            <p className="text-xs text-ink-muted leading-relaxed">{item.desc}</p>
          </div>
        ))}
      </div>
    </div>
  );
}

export function VerificationBanner({
  verificationState,
  verifiedAt,
  isDemoFixture,
  isDemoSample,
  isClosed,
  nextCycleHint,
}: {
  verificationState: VerificationState;
  verifiedAt?: string;
  isDemoFixture?: boolean;
  isDemoSample?: boolean;
  isClosed?: boolean;
  nextCycleHint?: string;
}) {
  const t = useTranslations("trust");
  const locale = useAppStore((s) => s.locale);

  return (
    <div className="space-y-3">
      {isDemoSample && (
        <div
          role="alert"
          className="bg-brand-turmeric-soft border-2 border-brand-turmeric rounded-card p-4 flex items-start gap-3"
        >
          <AlertTriangle className="w-6 h-6 text-[#8C5A00] shrink-0 mt-0.5" />
          <div>
            <p className="font-extrabold text-ink">
              DEMO — NOT REAL GOVERNMENT SCHEMES
            </p>
            <p className="text-sm text-ink-muted mt-1">
              You are viewing sample demonstration data because a live PostgreSQL database is not connected. Do not rely on demo figures for real applications.
            </p>
          </div>
        </div>
      )}

      {!isDemoSample &&
        (isDemoFixture ||
          verificationState === "UNVERIFIED" ||
          verificationState === "UNDER_REVIEW") && (
        <div
          role="alert"
          className="bg-brand-terracotta-soft border-2 border-brand-terracotta rounded-card p-4 flex items-start gap-3"
        >
          <ShieldAlert className="w-6 h-6 text-brand-terracotta shrink-0 mt-0.5" />
          <div>
            <p className="font-bold text-brand-terracotta">
              {t("unverifiedDraft")}
            </p>
            <p className="text-sm text-ink mt-1">
              This record has NOT completed two-person steward verification against a Tier 1 official source. It is excluded from eligibility checks and coverage counts.
            </p>
          </div>
        </div>
      )}

      {verificationState === "STALE" && (
        <div
          role="alert"
          className="bg-brand-turmeric-soft border-2 border-brand-turmeric rounded-card p-4 flex items-start gap-3"
        >
          <AlertTriangle className="w-6 h-6 text-[#8C5A00] shrink-0 mt-0.5" />
          <div>
            <p className="font-bold text-ink">
              {t("staleWarning")}
            </p>
            {verifiedAt && (
              <p className="text-sm text-ink-muted mt-1">
                Last verified on {formatDateShort(verifiedAt, locale)}. Rules or ceilings may have changed since then.
              </p>
            )}
          </div>
        </div>
      )}

      {isClosed && (
        <div
          role="status"
          className="bg-surface-muted border-2 border-surface-border rounded-card p-4 flex items-start gap-3"
        >
          <Info className="w-6 h-6 text-ink-muted shrink-0 mt-0.5" />
          <div>
            <p className="font-bold text-ink">{t("closedBanner")}</p>
            <p className="text-sm text-ink-muted mt-1">
              {nextCycleHint ??
                "Applications for this cycle have closed. Check the official department portal or ask your Block Agriculture Office when the next cycle opens."}
            </p>
          </div>
        </div>
      )}
    </div>
  );
}

export function SourceDrawer({
  sources,
  label = "View Source & Verification Citation",
}: {
  sources: SourceCitation[];
  label?: string;
}) {
  const [open, setOpen] = useState(false);
  const locale = useAppStore((s) => s.locale);

  if (!sources || sources.length === 0) return null;

  return (
    <div className="border border-surface-border rounded-input bg-surface-sand/50">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        className="w-full min-h-[44px] px-3.5 py-2 flex items-center justify-between text-left text-sm font-semibold text-brand-teal hover:bg-surface-muted/60 rounded-input"
      >
        <span className="flex items-center gap-2">
          <ShieldCheck className="w-4 h-4 shrink-0" />
          {label} ({sources.length})
        </span>
        {open ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
      </button>

      {open && (
        <div className="px-3.5 pb-3.5 pt-1 space-y-2.5 border-t border-surface-border/70">
          {sources.map((src) => (
            <div key={src.id} className="text-sm space-y-1 bg-surface-white p-3 rounded-input border border-surface-border/60">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="font-semibold text-ink">{src.title}</span>
                <span className="text-xs px-2 py-0.5 rounded-full bg-brand-teal-soft text-brand-teal font-semibold">
                  {src.kind}
                </span>
              </div>
              <p className="text-xs text-ink-muted">
                Publisher: {src.publisher} {src.docRef ? `· Ref: ${src.docRef}` : ""}
              </p>
              {src.locator && (
                <p className="text-xs text-ink-muted">Section: {src.locator}</p>
              )}
              <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                <span className="text-xs text-ink-subtle">
                  Retrieved: {formatDateShort(src.retrievedAt, locale)}
                </span>
                <ExternalOfficialLink
                  url={src.url}
                  label="Open official document"
                  variant="link"
                />
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

export function FraudWarningBanner({ className }: { className?: string }) {
  const t = useTranslations("global");
  return (
    <div
      role="note"
      className={cn(
        "bg-brand-terracotta-soft border border-brand-terracotta/50 rounded-card p-4 flex items-start gap-3",
        className
      )}
    >
      <ShieldAlert className="w-6 h-6 text-brand-terracotta shrink-0 mt-0.5" />
      <div>
        <h4 className="font-bold text-brand-terracotta text-sm sm:text-base">
          {t("fraudWarningTitle")}
        </h4>
        <p className="text-sm text-ink mt-1 leading-relaxed">
          {t("fraudWarningBody")}
        </p>
      </div>
    </div>
  );
}

export function PreliminaryNotice({ className }: { className?: string }) {
  const t = useTranslations("global");
  return (
    <div
      role="status"
      className={cn(
        "bg-trust-preliminary-bg border border-trust-preliminary-border rounded-card p-4 flex items-start gap-3",
        className
      )}
    >
      <Gauge className="w-5 h-5 text-trust-preliminary-fg shrink-0 mt-0.5" />
      <p className="text-sm sm:text-base font-semibold text-trust-preliminary-fg">
        {t("preliminaryNotice")}
      </p>
    </div>
  );
}

export function ExternalOfficialLink({
  url,
  label = "Go to Official Website",
  variant = "button",
  className,
}: {
  url: string;
  label?: string;
  variant?: "button" | "outline" | "link";
  className?: string;
}) {
  const [open, setOpen] = useState(false);
  const { allowed, hostname } = isAllowlistedOfficialUrl(url);

  const trigger =
    variant === "link" ? (
      <button
        type="button"
        onClick={() => setOpen(true)}
        className={cn(
          "inline-flex items-center gap-1 text-xs font-semibold text-brand-teal underline underline-offset-2 hover:text-brand-teal-dark cursor-pointer",
          className
        )}
      >
        <span>{label}</span>
        <ExternalLink className="w-3.5 h-3.5" />
      </button>
    ) : (
      <Button
        type="button"
        variant={variant === "outline" ? "outline" : "primary"}
        onClick={() => setOpen(true)}
        className={className}
      >
        <span>{label}</span>
        <ExternalLink className="w-4 h-4" />
      </Button>
    );

  return (
    <Dialog.Root open={open} onOpenChange={setOpen}>
      {trigger}
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 bg-black/50 z-50" />
        <Dialog.Content className="fixed left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 z-50 w-[92vw] max-w-lg bg-surface-white rounded-card border border-surface-border shadow-elevated p-6 space-y-4">
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <div className="w-10 h-10 rounded-full bg-brand-teal-soft text-brand-teal flex items-center justify-center shrink-0">
                <ShieldCheck className="w-5 h-5" />
              </div>
              <Dialog.Title className="text-lg font-bold text-ink">
                You are leaving KisanSetu
              </Dialog.Title>
            </div>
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

          <Dialog.Description className="text-sm text-ink-muted leading-relaxed">
            You are going to an external official government portal to submit or check your application.{" "}
            <strong className="text-ink">
              KisanSetu does not collect your application, Aadhaar number, or fees.
            </strong>
          </Dialog.Description>

          <div className="p-3.5 rounded-input bg-surface-sand border border-surface-border space-y-1">
            <p className="text-xs font-semibold text-ink-muted uppercase tracking-wide">
              Destination Domain Check
            </p>
            <p className="text-sm font-mono font-semibold text-ink break-all">{url}</p>
            {allowed ? (
              <p className="text-xs font-semibold text-trust-verified-fg flex items-center gap-1.5 pt-1">
                <ShieldCheck className="w-4 h-4" />
                Domain allowlisted ({hostname})
              </p>
            ) : (
              <p className="text-xs font-semibold text-brand-terracotta flex items-center gap-1.5 pt-1">
                <AlertTriangle className="w-4 h-4" />
                Domain not in allowlist ({hostname || "unknown"}). Proceed carefully!
              </p>
            )}
          </div>

          <FraudWarningBanner />

          <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-2.5 pt-2">
            <Dialog.Close asChild>
              <Button type="button" variant="outline">
                Cancel & Stay Here
              </Button>
            </Dialog.Close>
            <a
              href={url}
              target="_blank"
              rel="noopener noreferrer"
              onClick={() => setOpen(false)}
              className="inline-flex items-center justify-center gap-2 min-h-[48px] px-5 py-2.5 rounded-input bg-brand-teal text-white font-semibold hover:bg-brand-teal-dark"
            >
              <span>Continue to Official Portal</span>
              <ExternalLink className="w-4 h-4" />
            </a>
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
