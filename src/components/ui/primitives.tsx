"use client";

import React from "react";
import { cn } from "@/lib/utils/format";
import { AlertCircle, FolderOpen, RefreshCw, WifiOff } from "lucide-react";

interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: "primary" | "secondary" | "accent" | "outline" | "ghost" | "danger";
  size?: "sm" | "md" | "lg";
}

export const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, variant = "primary", size = "md", children, ...props }, ref) => {
    const variants: Record<NonNullable<ButtonProps["variant"]>, string> = {
      primary:
        "bg-brand-teal text-white hover:bg-brand-teal-dark border border-transparent",
      secondary:
        "bg-brand-teal-soft text-brand-teal hover:bg-[#d3e8e8] border border-brand-teal/20",
      accent:
        "bg-brand-turmeric text-ink font-semibold hover:bg-[#d4920f] border border-transparent",
      outline:
        "bg-surface-white text-ink border border-surface-border hover:bg-surface-muted",
      ghost:
        "bg-transparent text-ink hover:bg-surface-muted border border-transparent",
      danger:
        "bg-brand-terracotta text-white hover:bg-[#963820] border border-transparent",
    };

    const sizes: Record<NonNullable<ButtonProps["size"]>, string> = {
      sm: "min-h-[44px] px-3.5 py-2 text-sm",
      md: "min-h-[48px] px-5 py-2.5 text-base",
      lg: "min-h-[54px] px-6 py-3 text-base font-semibold",
    };

    return (
      <button
        ref={ref}
        className={cn(
          "inline-flex items-center justify-center gap-2 rounded-input font-medium transition-colors duration-150 disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer select-none",
          variants[variant],
          sizes[size],
          className
        )}
        {...props}
      >
        {children}
      </button>
    );
  }
);
Button.displayName = "Button";

export function Card({
  className,
  children,
  ...props
}: React.HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      className={cn(
        "card-surface bg-surface-white border border-surface-border rounded-card shadow-card",
        className
      )}
      {...props}
    >
      {children}
    </div>
  );
}

export function Input({
  className,
  ...props
}: React.InputHTMLAttributes<HTMLInputElement>) {
  return (
    <input
      className={cn(
        "w-full min-h-[48px] px-4 py-2.5 rounded-input bg-surface-white border border-surface-border text-ink placeholder:text-ink-subtle text-base transition-colors focus:border-brand-teal",
        className
      )}
      {...props}
    />
  );
}

export function SelectNative({
  className,
  children,
  ...props
}: React.SelectHTMLAttributes<HTMLSelectElement>) {
  return (
    <select
      className={cn(
        "w-full min-h-[48px] px-3.5 py-2.5 rounded-input bg-surface-white border border-surface-border text-ink text-base focus:border-brand-teal",
        className
      )}
      {...props}
    >
      {children}
    </select>
  );
}

export function SkeletonCard() {
  return (
    <div className="bg-surface-white border border-surface-border rounded-card p-5 animate-pulse space-y-3">
      <div className="h-4 w-1/3 bg-surface-muted rounded" />
      <div className="h-6 w-3/4 bg-surface-muted rounded" />
      <div className="h-4 w-full bg-surface-muted rounded" />
      <div className="h-10 w-1/2 bg-surface-muted rounded mt-4" />
    </div>
  );
}

export function EmptyState({
  title,
  body,
  action,
}: {
  title: string;
  body: string;
  action?: React.ReactNode;
}) {
  return (
    <Card className="p-8 text-center max-w-xl mx-auto">
      <div className="w-12 h-12 rounded-full bg-surface-muted text-ink-muted flex items-center justify-center mx-auto mb-3">
        <FolderOpen className="w-6 h-6" />
      </div>
      <h3 className="text-lg font-bold text-ink">{title}</h3>
      <p className="text-ink-muted mt-1.5 text-base">{body}</p>
      {action && <div className="mt-5 flex justify-center">{action}</div>}
    </Card>
  );
}

export function ErrorState({
  title = "Unable to load right now",
  body,
  message,
  onRetry,
  offline,
}: {
  title?: string;
  body?: string;
  message?: string;
  onRetry?: () => void;
  offline?: boolean;
}) {
  const displayBody = message ?? body ?? "Please check your connection or try again.";
  return (
    <Card className="p-8 text-center max-w-xl mx-auto border-brand-terracotta/40">
      <div className="w-12 h-12 rounded-full bg-brand-terracotta-soft text-brand-terracotta flex items-center justify-center mx-auto mb-3">
        {offline ? <WifiOff className="w-6 h-6" /> : <AlertCircle className="w-6 h-6" />}
      </div>
      <h3 className="text-lg font-bold text-ink">{title}</h3>
      <p className="text-ink-muted mt-1.5 text-base">{displayBody}</p>
      {onRetry && (
        <div className="mt-5 flex justify-center">
          <Button variant="outline" onClick={onRetry}>
            <RefreshCw className="w-4 h-4" />
            Retry
          </Button>
        </div>
      )}
    </Card>
  );
}
