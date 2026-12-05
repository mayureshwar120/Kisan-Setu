"use client";

import React, { useState } from "react";
import { Calculator, ChevronDown, ChevronUp, Clock } from "lucide-react";
import type { Scheme } from "@/types/domain";
import { useAppStore } from "@/lib/store/useAppStore";
import { computeSchemeBenefitEstimate } from "@/features/benefits/estimator";
import { formatInr, getLocalizedText } from "@/lib/utils/format";
import { Card, Input } from "@/components/ui/primitives";
import { SampleDataBadge } from "@/components/shared/DemoModeControls";
import { TrustBadge } from "@/components/trust/TrustComponents";

export function BenefitEstimatorWidget({ scheme }: { scheme: Scheme }) {
  const locale = useAppStore((s) => s.locale);
  const wizardProfile = useAppStore((s) => s.wizardProfile);
  const formula = scheme.benefitFormula;

  const [customCost, setCustomCost] = useState<number>(
    formula?.unitCostDefaultInr ?? 100000
  );
  const [showFormula, setShowFormula] = useState(false);

  if (!formula) {
    return (
      <Card className="p-5 bg-surface-sand/60">
        <p className="text-sm font-semibold text-ink">
          No interactive calculator is enabled for this scheme yet.
        </p>
        <p className="text-sm text-ink-muted mt-1">
          Per KisanSetu policy, benefit calculators appear only when a verified formula and official cost norm exist.
        </p>
      </Card>
    );
  }

  const estimate = computeSchemeBenefitEstimate(scheme, wizardProfile, customCost);

  return (
    <Card className="p-5 space-y-4 border-brand-turmeric/60 bg-brand-turmeric-soft/25">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Calculator className="w-5 h-5 text-[#8C5A00]" />
          <h3 className="font-bold text-lg text-ink">
            {scheme.isDemoSample ? "Benefit Estimator" : "Verified Benefit Estimator"}
          </h3>
        </div>
        <div className="flex items-center gap-2">
          {scheme.isDemoSample && <SampleDataBadge />}
          <TrustBadge trustClass="ESTIMATE" />
        </div>
      </div>

      <p className="text-sm text-ink-muted">
        {getLocalizedText(formula.description, locale).value}
      </p>

      {formula.type !== "FIXED_ANNUAL" && (
        <div className="max-w-sm">
          <label htmlFor="unit-cost-input" className="block text-sm font-semibold mb-1.5">
            {formula.type === "PER_ACRE_PREMIUM"
              ? "Notified Sum Insured per Acre (₹)"
              : "Estimated Equipment / System Cost (₹)"}
          </label>
          <Input
            id="unit-cost-input"
            type="number"
            min={5000}
            max={2000000}
            step={5000}
            value={customCost}
            onChange={(e) => setCustomCost(Number(e.target.value) || 0)}
          />
        </div>
      )}

      {estimate && (
        <div className="p-4 rounded-input bg-surface-white border border-surface-border space-y-2">
          <p className="text-xs font-semibold uppercase tracking-wide text-ink-muted">
            Estimated Benefit Range (Not a Guarantee)
          </p>
          <p className="text-2xl sm:text-3xl font-extrabold text-brand-teal">
            {estimate.min === estimate.max
              ? formatInr(estimate.max)
              : `${formatInr(estimate.min)} – ${formatInr(estimate.max)}`}
          </p>
          {formula.maxCeilingInr && (
            <p className="text-xs font-semibold text-ink-muted">
              Official Scheme Ceiling: {formatInr(formula.maxCeilingInr)} · Rate Date: {formula.rateDate}
            </p>
          )}
        </div>
      )}

      <div className="p-3.5 rounded-input bg-surface-white border border-surface-border flex items-start gap-2.5">
        <Clock className="w-4 h-4 text-brand-teal shrink-0 mt-0.5" />
        <div className="text-sm">
          <span className="font-semibold text-ink">When money arrives (Cash-flow): </span>
          <span className="text-ink-muted">
            {getLocalizedText(formula.cashflowNote, locale).value}
          </span>
        </div>
      </div>

      <div>
        <button
          type="button"
          onClick={() => setShowFormula((s) => !s)}
          className="inline-flex items-center gap-1.5 text-sm font-semibold text-brand-teal hover:underline cursor-pointer"
        >
          <span>{showFormula ? "Hide formula & assumptions" : "Show formula & assumptions"}</span>
          {showFormula ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
        </button>

        {showFormula && estimate && (
          <div className="mt-2 p-3.5 rounded-input bg-surface-white border border-surface-border text-xs space-y-1.5">
            <p className="font-mono text-ink font-semibold">{estimate.formulaText}</p>
            <ul className="list-disc pl-4 text-ink-muted space-y-1">
              {estimate.assumptions.map((a, idx) => (
                <li key={idx}>{a}</li>
              ))}
            </ul>
            <p className="text-ink-subtle pt-1">Source: {formula.sourceRef}</p>
          </div>
        )}
      </div>
    </Card>
  );
}
