import React from "react";
import Link from "next/link";
import { Card } from "@/components/ui/primitives";
import { Mail, PhoneCall } from "lucide-react";

export default function ContactPage() {
  return (
    <div className="max-w-4xl mx-auto px-4 sm:px-6 py-10 space-y-6">
      <h1 className="text-3xl font-extrabold text-ink">Contact KisanSetu</h1>
      <div className="grid gap-4 sm:grid-cols-2">
        <Card className="p-6 space-y-2">
          <PhoneCall className="w-6 h-6 text-brand-teal" />
          <h2 className="font-bold text-lg text-ink">Farmer Helpline & Callbacks</h2>
          <p className="text-sm text-ink-muted">
            For scheme help, call the National Kisan Call Centre at <strong>1800-180-1551</strong> or request a vetted partner callback on our Help page.
          </p>
          <Link href="/help" className="text-sm font-bold text-brand-teal hover:underline inline-block pt-1">
            Go to Help Center →
          </Link>
        </Card>
        <Card className="p-6 space-y-2">
          <Mail className="w-6 h-6 text-brand-teal" />
          <h2 className="font-bold text-lg text-ink">FPO / KVK / Data Partnerships</h2>
          <p className="text-sm text-ink-muted">
            Agricultural universities, FPOs, and state departments interested in content stewardship can reach our team at <strong>stewards@kisansetu.in</strong>.
          </p>
        </Card>
      </div>
    </div>
  );
}
