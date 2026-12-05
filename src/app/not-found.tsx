import Link from "next/link";
import { PublicShell } from "@/components/layout/PublicShell";
import { Card } from "@/components/ui/primitives";
import { Compass } from "lucide-react";

export default function NotFoundPage() {
  return (
    <PublicShell>
      <div className="max-w-xl mx-auto px-4 py-16 text-center">
        <Card className="p-8 space-y-4">
          <div className="w-14 h-14 rounded-full bg-brand-teal-soft text-brand-teal flex items-center justify-center mx-auto">
            <Compass className="w-7 h-7" />
          </div>
          <h1 className="text-2xl font-extrabold text-ink">Page not found</h1>
          <p className="text-ink-muted">
            The scheme or page you are looking for may have moved or does not exist.
          </p>
          <div className="flex flex-wrap justify-center gap-3 pt-2">
            <Link
              href="/"
              className="min-h-[48px] px-5 py-2.5 rounded-input bg-brand-teal text-white font-semibold inline-flex items-center"
            >
              Go Home
            </Link>
            <Link
              href="/schemes"
              className="min-h-[48px] px-5 py-2.5 rounded-input border border-surface-border bg-surface-white font-semibold inline-flex items-center"
            >
              Explore Schemes
            </Link>
          </div>
        </Card>
      </div>
    </PublicShell>
  );
}
