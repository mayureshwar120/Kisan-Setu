"use client";

import React from "react";
import * as Progress from "@radix-ui/react-progress";
import {
  AlertCircle,
  CheckCircle2,
  Clock,
  FileCheck2,
  IndianRupee,
  MapPin,
  Printer,
  Share2,
} from "lucide-react";
import type { DocumentCheckStatus, Scheme } from "@/types/domain";
import { DOCUMENT_TYPES } from "@/lib/mock-data/documents";
import { useAppStore } from "@/lib/store/useAppStore";
import { cn, getLocalizedText } from "@/lib/utils/format";
import { Button, Card } from "@/components/ui/primitives";
import { TrustBadge } from "@/components/trust/TrustComponents";

export function DocumentChecklistWidget({
  schemes,
  title,
}: {
  schemes: Scheme[];
  title?: string;
}) {
  const locale = useAppStore((s) => s.locale);
  const documentStatuses = useAppStore((s) => s.documentStatuses);
  const setDocumentStatus = useAppStore((s) => s.setDocumentStatus);
  const pushToast = useAppStore((s) => s.pushToast);

  // Consolidate unique document requirements across the given scheme(s)
  const consolidated = React.useMemo(() => {
    const map = new Map<
      string,
      {
        docId: string;
        schemeIds: string[];
        schemeNames: string[];
        requirement: "REQUIRED" | "CONDITIONAL" | "OPTIONAL";
        whyRequired: string;
      }
    >();

    for (const scheme of schemes) {
      const sName = getLocalizedText(scheme.name, locale).value;
      for (const req of scheme.documents) {
        const existing = map.get(req.documentId);
        const why = getLocalizedText(req.whyRequired, locale).value;
        if (existing) {
          existing.schemeIds.push(scheme.id);
          existing.schemeNames.push(sName);
          if (req.requirement === "REQUIRED") existing.requirement = "REQUIRED";
        } else {
          map.set(req.documentId, {
            docId: req.documentId,
            schemeIds: [scheme.id],
            schemeNames: [sName],
            requirement: req.requirement,
            whyRequired: why,
          });
        }
      }
    }
    return Array.from(map.values());
  }, [schemes, locale]);

  const primarySchemeId = schemes[0]?.id ?? "combined";

  const getStatusForDoc = (docId: string, schemeIds: string[]): DocumentCheckStatus => {
    for (const sid of schemeIds) {
      const st = documentStatuses[sid]?.[docId];
      if (st) return st;
    }
    return "NEED";
  };

  const setStatusAcrossSchemes = (
    docId: string,
    schemeIds: string[],
    status: DocumentCheckStatus
  ) => {
    for (const sid of schemeIds) {
      setDocumentStatus(sid, docId, status);
    }
  };

  const totalCount = consolidated.length;
  const haveCount = consolidated.filter(
    (item) => getStatusForDoc(item.docId, item.schemeIds) === "HAVE"
  ).length;
  const readinessPct = totalCount > 0 ? Math.round((haveCount / totalCount) * 100) : 0;

  const handleShare = async () => {
    const lines = consolidated.map((item) => {
      const doc = DOCUMENT_TYPES.find((d) => d.id === item.docId);
      const st = getStatusForDoc(item.docId, item.schemeIds);
      return `[${st}] ${doc ? getLocalizedText(doc.name, locale).value : item.docId}`;
    });
    const text = `KisanSetu Document Checklist (${readinessPct}% ready):\n${lines.join("\n")}`;

    if (navigator.share) {
      try {
        await navigator.share({ title: "KisanSetu Document Checklist", text });
        return;
      } catch {
        // fallback to clipboard
      }
    }
    await navigator.clipboard?.writeText(text);
    pushToast({
      title: "Checklist copied to clipboard",
      description: "You can paste and share it via WhatsApp or SMS.",
      variant: "success",
    });
  };

  if (consolidated.length === 0) {
    return (
      <Card className="p-6 text-center">
        <p className="font-semibold text-ink">No verified document requirements listed yet.</p>
      </Card>
    );
  }

  return (
    <div className="space-y-5">
      {/* Readiness Meter Header */}
      <Card className="p-5 bg-surface-white space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <div className="flex flex-wrap items-center gap-2 mb-1">
              <h3 className="text-lg font-extrabold text-ink">
                {title ?? "Document Readiness Checklist"}
              </h3>
              <TrustBadge trustClass="SELF_REPORTED" />
            </div>
            <p className="text-sm text-ink-muted">
              Tick what you already have. Your readiness stays saved on this device (no document upload required).
            </p>
          </div>
          <div className="flex items-center gap-2 no-print">
            <Button type="button" variant="outline" size="sm" onClick={() => window.print()}>
              <Printer className="w-4 h-4" />
              <span>Print</span>
            </Button>
            <Button type="button" variant="secondary" size="sm" onClick={handleShare}>
              <Share2 className="w-4 h-4" />
              <span>Share</span>
            </Button>
          </div>
        </div>

        <div className="space-y-2">
          <div className="flex items-center justify-between text-sm font-bold">
            <span className="text-ink">
              Readiness: {haveCount} of {totalCount} documents ready
            </span>
            <span className="text-brand-teal">{readinessPct}%</span>
          </div>
          <Progress.Root
            value={readinessPct}
            className="relative overflow-hidden bg-surface-muted rounded-full w-full h-3.5"
          >
            <Progress.Indicator
              className="bg-brand-teal h-full transition-all duration-300"
              style={{ width: `${readinessPct}%` }}
            />
          </Progress.Root>
        </div>
      </Card>

      {/* Document Cards */}
      <div className="space-y-4" data-scheme-id={primarySchemeId}>
        {consolidated.map((item) => {
          const doc = DOCUMENT_TYPES.find((d) => d.id === item.docId);
          if (!doc) return null;
          const status = getStatusForDoc(item.docId, item.schemeIds);

          return (
            <Card
              key={item.docId}
              className={cn(
                "p-5 space-y-4 border-l-4",
                status === "HAVE"
                  ? "border-l-brand-teal"
                  : status === "APPLIED"
                    ? "border-l-brand-turmeric"
                    : "border-l-brand-terracotta"
              )}
            >
              <div className="flex flex-col md:flex-row md:items-start justify-between gap-4">
                <div className="space-y-1.5 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <FileCheck2 className="w-5 h-5 text-brand-teal shrink-0" />
                    <h4 className="text-base sm:text-lg font-bold text-ink">
                      {getLocalizedText(doc.name, locale).value}
                    </h4>
                    <span
                      className={cn(
                        "px-2 py-0.5 rounded-full text-xs font-bold",
                        item.requirement === "REQUIRED"
                          ? "bg-brand-terracotta-soft text-brand-terracotta"
                          : "bg-surface-muted text-ink-muted"
                      )}
                    >
                      {item.requirement}
                    </span>
                  </div>

                  <p className="text-sm text-ink-muted">
                    {getLocalizedText(doc.description, locale).value}
                  </p>

                  {schemes.length > 1 && (
                    <p className="text-xs font-semibold text-brand-teal">
                      Used for: {item.schemeNames.join(" · ")}
                    </p>
                  )}
                </div>

                {/* Status Toggle Buttons */}
                <div
                  role="group"
                  aria-label={`Status for ${doc.name.en}`}
                  className="grid grid-cols-3 gap-1.5 shrink-0 no-print"
                >
                  {(
                    [
                      { key: "HAVE", label: "Have" },
                      { key: "APPLIED", label: "Applied for" },
                      { key: "NEED", label: "Need" },
                    ] as const
                  ).map((opt) => {
                    const active = status === opt.key;
                    return (
                      <button
                        key={opt.key}
                        type="button"
                        onClick={() =>
                          setStatusAcrossSchemes(item.docId, item.schemeIds, opt.key)
                        }
                        aria-pressed={active}
                        className={cn(
                          "min-h-[46px] px-3 py-1.5 rounded-input border text-xs sm:text-sm font-bold transition-colors cursor-pointer",
                          active && opt.key === "HAVE" && "bg-brand-teal text-white border-brand-teal",
                          active && opt.key === "APPLIED" && "bg-brand-turmeric text-ink border-brand-turmeric",
                          active && opt.key === "NEED" && "bg-brand-terracotta text-white border-brand-terracotta",
                          !active && "bg-surface-white text-ink-muted border-surface-border hover:bg-surface-muted"
                        )}
                      >
                        {opt.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-3 pt-2 border-t border-surface-border/70 text-xs sm:text-sm">
                <div className="space-y-0.5">
                  <p className="font-bold text-ink">Why required</p>
                  <p className="text-ink-muted">{item.whyRequired}</p>
                </div>
                <div className="space-y-0.5">
                  <p className="font-bold text-ink flex items-center gap-1">
                    <MapPin className="w-3.5 h-3.5 text-brand-teal" />
                    Where to get it
                  </p>
                  <p className="text-ink-muted">{getLocalizedText(doc.whereToGet, locale).value}</p>
                </div>
                <div className="space-y-0.5">
                  <p className="font-bold text-ink flex items-center gap-1">
                    <Clock className="w-3.5 h-3.5 text-brand-teal" />
                    Typical time & cost
                  </p>
                  <p className="text-ink-muted">
                    {doc.typicalTime} ·{" "}
                    <span className="inline-flex items-center">
                      <IndianRupee className="w-3 h-3" />
                      {doc.typicalCost.replace("₹", "")}
                    </span>
                  </p>
                </div>
                <div className="space-y-0.5">
                  <p className="font-bold text-ink flex items-center gap-1">
                    <CheckCircle2 className="w-3.5 h-3.5 text-brand-teal" />
                    Validity
                  </p>
                  <p className="text-ink-muted">{doc.validity}</p>
                </div>
              </div>

              {doc.commonMistakes.length > 0 && (
                <div className="p-3 rounded-input bg-brand-turmeric-soft/50 border border-brand-turmeric/40 text-xs sm:text-sm flex items-start gap-2">
                  <AlertCircle className="w-4 h-4 text-[#8C5A00] shrink-0 mt-0.5" />
                  <div>
                    <span className="font-bold text-ink">Avoid common mistake: </span>
                    <span className="text-ink-muted">
                      {getLocalizedText(doc.commonMistakes[0]!, locale).value}
                    </span>
                  </div>
                </div>
              )}
            </Card>
          );
        })}
      </div>
    </div>
  );
}
