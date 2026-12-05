import React from "react";
import { Card } from "@/components/ui/primitives";

export default function PrivacyPage() {
  return (
    <div className="max-w-4xl mx-auto px-4 sm:px-6 py-10 space-y-6">
      <h1 className="text-3xl font-extrabold text-ink">Privacy & DPDP Act 2023 Rights</h1>
      <Card className="p-6 space-y-4 text-ink-muted leading-relaxed">
        <p>
          KisanSetu follows privacy by default aligned with India&apos;s Digital Personal Data Protection (DPDP) Act, 2023:
        </p>
        <ul className="list-disc pl-5 space-y-2">
          <li><strong className="text-ink">Zero sensitive IDs collected:</strong> We NEVER ask for Aadhaar numbers, bank account numbers, passwords, or government portal OTPs.</li>
          <li><strong className="text-ink">No wall before value:</strong> Discovery and the Eligibility Wizard work without logging in. Unauthenticated inputs stay only on your device.</li>
          <li><strong className="text-ink">Explicit consent:</strong> Saving eligibility history, reminders, or callback requests requires separate opt-in consent.</li>
          <li><strong className="text-ink">Right to export & erase:</strong> Signed-in users can export all data as JSON or delete their account anytime from Account Settings.</li>
          <li><strong className="text-ink">No ads or data resale:</strong> Farmer profiles are never sold, rented, or used for sponsored scheme ranking.</li>
        </ul>
      </Card>
    </div>
  );
}
