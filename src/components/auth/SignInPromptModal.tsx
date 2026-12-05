"use client";

import React from "react";
import { usePathname, useRouter } from "next/navigation";
import * as Dialog from "@radix-ui/react-dialog";
import { BookmarkCheck, ShieldCheck, X } from "lucide-react";
import { useAppStore } from "@/lib/store/useAppStore";
import { Button } from "@/components/ui/primitives";

export function SignInPromptModal() {
  const router = useRouter();
  const pathname = usePathname();
  const authPrompt = useAppStore((s) => s.authPrompt);
  const closeAuthPrompt = useAppStore((s) => s.closeAuthPrompt);
  const backendDatabaseStatus = useAppStore((s) => s.backendDatabaseStatus);
  const authProviders = useAppStore((s) => s.authProviders);
  const authUnavailable =
    backendDatabaseStatus === "NOT_CONFIGURED" ||
    backendDatabaseStatus === "UNAVAILABLE" ||
    authProviders?.databaseConfigured === false ||
    authProviders?.sessionSecretConfigured === false;

  return (
    <Dialog.Root
      open={authPrompt.open}
      onOpenChange={(open) => {
        if (!open) closeAuthPrompt();
      }}
    >
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 bg-black/50 z-50" />
        <Dialog.Content className="fixed left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 z-50 w-[92vw] max-w-md bg-surface-white rounded-card border border-surface-border shadow-elevated p-6 space-y-4">
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-full bg-brand-teal-soft text-brand-teal flex items-center justify-center shrink-0">
                <BookmarkCheck className="w-5 h-5" />
              </div>
              <Dialog.Title className="text-lg font-extrabold text-ink">
                Save &amp; Sync Across Devices
              </Dialog.Title>
            </div>
            <Dialog.Close asChild>
              <button
                type="button"
                aria-label="Close sign-in prompt"
                className="p-2 rounded-input hover:bg-surface-muted text-ink-muted cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </Dialog.Close>
          </div>

          <Dialog.Description className="text-sm text-ink-muted leading-relaxed">
            {authPrompt.reason ??
              "Sign in with Google, Email, or Mobile Number to save schemes, applications, and eligibility history across devices."}
          </Dialog.Description>

          <div className="p-3 rounded-input bg-surface-sand text-xs text-ink-muted flex items-start gap-2">
            <ShieldCheck className="w-4 h-4 text-brand-teal shrink-0 mt-0.5" />
            <span>
              Signing in is completely optional. You can browse all schemes, check eligibility, and read documents without creating an account.
            </span>
          </div>

          {authUnavailable && (
            <div className="p-3 rounded-input bg-brand-turmeric-soft border border-brand-turmeric text-xs text-ink">
              <strong>Account Sign-In &amp; Cloud Sync Unavailable:</strong>{" "}
              PostgreSQL database or session authentication is not configured in this preview deployment. Your Eligibility Wizard answers and Document Checklist progress are still saved locally on this device.
            </div>
          )}

          <div className="flex flex-col sm:flex-row gap-2.5 pt-1">
            {!authUnavailable && (
              <Button
                type="button"
                variant="primary"
                className="flex-1"
                onClick={() => {
                  closeAuthPrompt();
                  const next = pathname && pathname !== "/login" ? pathname : "/me";
                  router.push(`/login?next=${encodeURIComponent(next)}`);
                }}
              >
                Sign in (Google / Email / Mobile)
              </Button>
            )}
            <Button
              type="button"
              variant={authUnavailable ? "primary" : "outline"}
              className={authUnavailable ? "flex-1" : undefined}
              onClick={closeAuthPrompt}
            >
              Continue as Guest
            </Button>
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
