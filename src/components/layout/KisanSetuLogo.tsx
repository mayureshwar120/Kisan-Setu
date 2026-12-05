import React from "react";
import { cn } from "@/lib/utils/format";

/**
 * KisanSetu mark: an arch bridge built from agricultural furrow lines.
 * Readable at 16px and in one color; intentionally distinct from government emblems.
 */
export function KisanSetuLogo({
  className,
  inverted = false,
}: {
  className?: string;
  inverted?: boolean;
}) {
  return (
    <span className={cn("inline-flex items-center gap-2.5 select-none", className)}>
      <svg
        width="36"
        height="36"
        viewBox="0 0 36 36"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        aria-hidden="true"
        className="shrink-0"
      >
        <rect
          width="36"
          height="36"
          rx="10"
          fill={inverted ? "#FFFFFF" : "#0F5C5C"}
        />
        {/* Arch bridge span */}
        <path
          d="M6 23C9.5 13.5 14 10 18 10C22 10 26.5 13.5 30 23"
          stroke={inverted ? "#0F5C5C" : "#E8A317"}
          strokeWidth="3"
          strokeLinecap="round"
        />
        {/* Inner arch furrow */}
        <path
          d="M10.5 23C12.8 17 15.2 14.8 18 14.8C20.8 14.8 23.2 17 25.5 23"
          stroke={inverted ? "#0F5C5C" : "#FFFFFF"}
          strokeWidth="2.2"
          strokeLinecap="round"
        />
        {/* Field furrow base lines */}
        <path
          d="M5 26.5H31"
          stroke={inverted ? "#0F5C5C" : "#FFFFFF"}
          strokeWidth="2"
          strokeLinecap="round"
        />
        <path
          d="M8.5 30H27.5"
          stroke={inverted ? "#0F5C5C" : "#E8A317"}
          strokeWidth="1.8"
          strokeLinecap="round"
        />
      </svg>
      <span className="flex flex-col leading-none">
        <span
          className={cn(
            "text-xl font-extrabold tracking-tight",
            inverted ? "text-white" : "text-brand-teal"
          )}
        >
          KisanSetu
        </span>
        <span
          className={cn(
            "text-[11px] font-semibold tracking-wide",
            inverted ? "text-white/80" : "text-ink-muted"
          )}
        >
          किसानसेतू · किसानसेतु
        </span>
      </span>
    </span>
  );
}
