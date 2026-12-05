"use client";

import { ErrorState } from "@/components/ui/primitives";

export default function GlobalError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <div className="min-h-[60vh] flex items-center justify-center px-4 py-12">
      <ErrorState
        title="Something went wrong loading this page"
        body={error.message || "Please try again or return to the home page."}
        onRetry={reset}
      />
    </div>
  );
}
