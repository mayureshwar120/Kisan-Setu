import React from "react";
import { Card } from "@/components/ui/primitives";

export default function AccessibilityPage() {
  return (
    <div className="max-w-4xl mx-auto px-4 sm:px-6 py-10 space-y-6">
      <h1 className="text-3xl font-extrabold text-ink">Accessibility Statement (WCAG 2.2 AA)</h1>
      <Card className="p-6 space-y-4 text-ink-muted leading-relaxed">
        <p>
          KisanSetu is designed for low-end Android phones, bright outdoor sunlight, and users with varying reading and digital comfort:
        </p>
        <ul className="list-disc pl-5 space-y-2">
          <li>Minimum <strong className="text-ink">48 px touch targets</strong> and 16 px+ body typography using Mukta (Latin + Devanagari).</li>
          <li><strong className="text-ink">Sunlight (High-Contrast) Mode</strong> accessible from the header bar on every page.</li>
          <li><strong className="text-ink">Voice Search & Read-Aloud Audio</strong> for scheme summaries and eligibility results.</li>
          <li>Full keyboard navigation, clear Turmeric focus rings, 200% text scaling support, and reduced-motion compliance.</li>
        </ul>
      </Card>
    </div>
  );
}
