import React from "react";
import Link from "next/link";
import { ShieldCheck, Users, Clock, FileSearch } from "lucide-react";
import { TrustLegend } from "@/components/trust/TrustComponents";
import { Card } from "@/components/ui/primitives";

export default function TrustPage() {
  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 py-8 space-y-8">
      <div className="space-y-2 max-w-3xl">
        <div className="flex items-center gap-2 text-brand-teal font-bold text-sm">
          <ShieldCheck className="w-5 h-5" />
          <span>Truth Over Completeness</span>
        </div>
        <h1 className="text-2xl sm:text-3xl font-extrabold text-ink">
          How KisanSetu Verifies Information & Earns Trust
        </h1>
        <p className="text-ink-muted">
          Every fact shown on KisanSetu belongs to exactly one of five distinct information classes — paired with an icon, color, and label so you always know what is verified, what is an estimate, and what you entered yourself.
        </p>
      </div>

      <TrustLegend />

      <div className="grid gap-5 md:grid-cols-3">
        <Card className="p-5 space-y-2.5">
          <div className="w-10 h-10 rounded-full bg-brand-teal-soft text-brand-teal flex items-center justify-center">
            <FileSearch className="w-5 h-5" />
          </div>
          <h2 className="font-bold text-lg text-ink">1. No Source, No Record</h2>
          <p className="text-sm text-ink-muted leading-relaxed">
            Every scheme benefit, rule, and document requirement must cite a Tier 1 official source (Gazette notification, Ministry/Department guideline PDF, or official .gov.in portal) with retrieval date.
          </p>
        </Card>

        <Card className="p-5 space-y-2.5">
          <div className="w-10 h-10 rounded-full bg-brand-teal-soft text-brand-teal flex items-center justify-center">
            <Users className="w-5 h-5" />
          </div>
          <h2 className="font-bold text-lg text-ink">2. Two-Person Approval Rule</h2>
          <p className="text-sm text-ink-muted leading-relaxed">
            The content steward who drafts a scheme cannot approve it. An independent second reviewer checks every field and runs rule test cases before status becomes Verified.
          </p>
        </Card>

        <Card className="p-5 space-y-2.5">
          <div className="w-10 h-10 rounded-full bg-brand-turmeric-soft text-[#8C5A00] flex items-center justify-center">
            <Clock className="w-5 h-5" />
          </div>
          <h2 className="font-bold text-lg text-ink">3. Visible Expiry & Staleness</h2>
          <p className="text-sm text-ink-muted leading-relaxed">
            High-traffic schemes expire in 30 days (others in 90 days) unless re-checked. Expired schemes visibly show a yellow Stale warning banner rather than pretending to be fresh.
          </p>
        </Card>
      </div>

      <Card className="p-6 bg-brand-teal-soft/40 border-brand-teal/25 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="font-bold text-lg text-ink">See Live Coverage Across India</h2>
          <p className="text-sm text-ink-muted">
            Inspect verified vs inventoried counts for all 28 States and 8 Union Territories.
          </p>
        </div>
        <Link
          href="/coverage"
          className="min-h-[48px] px-5 py-2.5 rounded-input bg-brand-teal text-white font-semibold inline-flex items-center justify-center shrink-0"
        >
          Open Coverage Dashboard
        </Link>
      </Card>
    </div>
  );
}
