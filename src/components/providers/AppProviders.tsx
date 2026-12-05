"use client";

import React, { useEffect, useMemo, useState } from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { NextIntlClientProvider } from "next-intl";
import { useAppStore } from "@/lib/store/useAppStore";
import enMessages from "@locales/en.json";
import hiMessages from "@locales/hi.json";
import mrMessages from "@locales/mr.json";
import { AlertTriangle, CheckCircle2, Info, X } from "lucide-react";
import { AuthSyncProvider } from "@/components/auth/AuthSyncProvider";
import { SignInPromptModal } from "@/components/auth/SignInPromptModal";

const MESSAGES_MAP = {
  en: enMessages,
  hi: hiMessages,
  mr: mrMessages,
};

function ToastViewport() {
  const toasts = useAppStore((s) => s.toasts);
  const dismissToast = useAppStore((s) => s.dismissToast);

  if (toasts.length === 0) return null;

  return (
    <div
      aria-live="polite"
      className="fixed bottom-20 md:bottom-6 right-4 left-4 md:left-auto z-50 flex flex-col gap-2 max-w-md ml-auto pointer-events-none"
    >
      {toasts.map((toast) => {
        const icon =
          toast.variant === "success" ? (
            <CheckCircle2 className="w-5 h-5 text-brand-teal shrink-0" />
          ) : toast.variant === "warning" || toast.variant === "error" ? (
            <AlertTriangle className="w-5 h-5 text-brand-terracotta shrink-0" />
          ) : (
            <Info className="w-5 h-5 text-brand-teal shrink-0" />
          );

        return (
          <div
            key={toast.id}
            role="status"
            className="pointer-events-auto bg-surface-white border-2 border-surface-border rounded-card shadow-elevated p-4 flex items-start gap-3"
          >
            {icon}
            <div className="flex-1 min-w-0">
              <p className="font-semibold text-sm text-ink">{toast.title}</p>
              {toast.description && (
                <p className="text-sm text-ink-muted mt-0.5">{toast.description}</p>
              )}
            </div>
            <button
              type="button"
              onClick={() => dismissToast(toast.id)}
              aria-label="Dismiss notification"
              className="p-1.5 rounded-input hover:bg-surface-muted text-ink-muted"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        );
      })}
    </div>
  );
}

export function AppProviders({ children }: { children: React.ReactNode }) {
  const [queryClient] = useState(
    () =>
      new QueryClient({
        defaultOptions: {
          queries: {
            staleTime: 60 * 1000,
            retry: 1,
          },
        },
      })
  );

  const locale = useAppStore((s) => s.locale);
  const outdoorMode = useAppStore((s) => s.outdoorMode);

  useEffect(() => {
    document.documentElement.lang = locale;
  }, [locale]);

  useEffect(() => {
    document.documentElement.setAttribute(
      "data-outdoor-mode",
      outdoorMode ? "true" : "false"
    );
  }, [outdoorMode]);

  const messages = useMemo(() => MESSAGES_MAP[locale] ?? enMessages, [locale]);

  return (
    <QueryClientProvider client={queryClient}>
      <NextIntlClientProvider
        locale={locale}
        messages={messages}
        timeZone="Asia/Kolkata"
      >
        <AuthSyncProvider />
        {children}
        <SignInPromptModal />
        <ToastViewport />
      </NextIntlClientProvider>
    </QueryClientProvider>
  );
}
