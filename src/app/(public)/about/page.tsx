import React from "react";
import Link from "next/link";
import { Card } from "@/components/ui/primitives";

export default function AboutPage() {
  return (
    <div className="max-w-4xl mx-auto px-4 sm:px-6 py-10 space-y-6">
      <h1 className="text-3xl font-extrabold text-ink">About KisanSetu</h1>
      <Card className="p-6 space-y-4 text-ink-muted leading-relaxed">
        <p>
          <strong className="text-ink">KisanSetu (&quot;Farmer&apos;s Bridge&quot;)</strong> is an independent digital companion built to help Indian farmers discover, understand, check preliminary eligibility for, prepare documents for, and track government agricultural schemes.
        </p>
        <p>
          Farmers rarely lose benefits because schemes do not exist — they lose them due to fragmented information, complex eligibility rules, and document rejections. KisanSetu addresses those three gaps with plain local language (English, Hindi, Marathi), offline-first design, and strict source verification.
        </p>
        <p className="font-semibold text-brand-terracotta">
          Important: KisanSetu is NOT a government website, does not charge fees or commissions, and never submits applications on behalf of farmers.
        </p>
        <div className="pt-2">
          <Link href="/trust" className="text-brand-teal font-bold hover:underline">
            Read how our 5-Class Trust Model works →
          </Link>
        </div>
      </Card>
    </div>
  );
}
