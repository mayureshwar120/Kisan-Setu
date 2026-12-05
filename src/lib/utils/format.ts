import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";
import type { LocaleCode, LocalizedString } from "@/types/domain";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export function formatInr(amount: number): string {
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 0,
  }).format(amount);
}

export function formatIndianNumber(num: number): string {
  return new Intl.NumberFormat("en-IN").format(num);
}

export function formatDateShort(isoDate: string, locale: LocaleCode = "en"): string {
  const date = new Date(isoDate);
  if (Number.isNaN(date.getTime())) return isoDate;
  const localeMap: Record<LocaleCode, string> = {
    en: "en-IN",
    hi: "hi-IN",
    mr: "mr-IN",
  };
  return new Intl.DateTimeFormat(localeMap[locale], {
    day: "numeric",
    month: "short",
    year: "numeric",
  }).format(date);
}

export function getLocalizedText(
  text: LocalizedString,
  locale: LocaleCode
): { value: string; isDraftTranslation: boolean } {
  if (locale === "hi") {
    return {
      value: text.hi || text.en,
      isDraftTranslation: text.hiReviewed === false,
    };
  }
  if (locale === "mr") {
    return {
      value: text.mr || text.en,
      isDraftTranslation: text.mrReviewed === false,
    };
  }
  return { value: text.en, isDraftTranslation: false };
}

export function daysUntil(isoDate?: string): number | null {
  if (!isoDate) return null;
  const target = new Date(isoDate).getTime();
  if (Number.isNaN(target)) return null;
  const now = Date.now();
  return Math.ceil((target - now) / (1000 * 60 * 60 * 24));
}
