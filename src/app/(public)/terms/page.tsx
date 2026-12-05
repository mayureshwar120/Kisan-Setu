import React from "react";
import { Card } from "@/components/ui/primitives";

export default function TermsPage() {
  return (
    <div className="max-w-4xl mx-auto px-4 sm:px-6 py-10 space-y-6">
      <h1 className="text-3xl font-extrabold text-ink">Terms of Use</h1>
      <Card className="p-6 space-y-4 text-ink-muted leading-relaxed">
        <p>
          By using KisanSetu, you acknowledge that KisanSetu is an informational and preparation tool — not an official government department portal.
        </p>
        <ul className="list-disc pl-5 space-y-2">
          <li>Eligibility checks are <strong className="text-ink">preliminary</strong>; final eligibility and sanction decisions rest solely with the relevant Central or State government department.</li>
          <li>Benefit calculations are <strong className="text-ink">estimates</strong> based on published formulas and user inputs, not guarantees of payment.</li>
          <li>Applications logged in My Applications are <strong className="text-ink">self-reported</strong> unless explicitly marked as Live Government Confirmed through an authorized integration.</li>
        </ul>
      </Card>
    </div>
  );
}
