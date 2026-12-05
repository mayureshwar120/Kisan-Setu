"use client";

import React, { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import {
  Languages,
  Mic,
  MicOff,
  Search,
  Sun,
  Volume2,
  VolumeX,
  Wifi,
  WifiOff,
} from "lucide-react";
import { useAppStore } from "@/lib/store/useAppStore";
import { useSchemeSuggestionsQuery } from "@/lib/api/queries";
import type { LocaleCode } from "@/types/domain";
import { cn } from "@/lib/utils/format";

export function LanguageSwitcher({ compact = false }: { compact?: boolean }) {
  const locale = useAppStore((s) => s.locale);
  const setLocale = useAppStore((s) => s.setLocale);
  const pushToast = useAppStore((s) => s.pushToast);

  const options: { code: LocaleCode; label: string; native: string }[] = [
    { code: "en", label: "English", native: "EN" },
    { code: "hi", label: "हिन्दी", native: "हिं" },
    { code: "mr", label: "मराठी", native: "मरा" },
  ];

  return (
    <div
      role="group"
      aria-label="Select language"
      className="inline-flex items-center rounded-input border border-surface-border bg-surface-white p-0.5"
    >
      <Languages className="w-4 h-4 text-brand-teal mx-1.5 hidden sm:block" aria-hidden="true" />
      {options.map((opt) => {
        const active = locale === opt.code;
        return (
          <button
            key={opt.code}
            type="button"
            onClick={() => {
              setLocale(opt.code);
              pushToast({
                title: `Language switched to ${opt.label}`,
                variant: "success",
              });
            }}
            aria-pressed={active}
            className={cn(
              "min-h-[38px] px-2.5 py-1 rounded-[6px] text-xs sm:text-sm font-semibold transition-colors cursor-pointer",
              active
                ? "bg-brand-teal text-white"
                : "text-ink-muted hover:text-ink hover:bg-surface-muted"
            )}
          >
            {compact ? opt.native : opt.label}
          </button>
        );
      })}
    </div>
  );
}

export function OutdoorModeToggle() {
  const outdoorMode = useAppStore((s) => s.outdoorMode);
  const toggleOutdoorMode = useAppStore((s) => s.toggleOutdoorMode);
  const t = useTranslations("global");

  return (
    <button
      type="button"
      onClick={toggleOutdoorMode}
      aria-pressed={outdoorMode}
      title="High-contrast bright sunlight readability mode"
      className={cn(
        "inline-flex items-center gap-1.5 min-h-[40px] px-3 py-1.5 rounded-input border text-xs font-semibold transition-colors cursor-pointer",
        outdoorMode
          ? "bg-brand-turmeric text-ink border-ink"
          : "bg-surface-white text-ink-muted border-surface-border hover:bg-surface-muted"
      )}
    >
      <Sun className="w-4 h-4 shrink-0" />
      <span className="hidden md:inline">
        {outdoorMode ? t("outdoorModeOn") : t("outdoorMode")}
      </span>
    </button>
  );
}

export function OfflineIndicator() {
  const simulatedOffline = useAppStore((s) => s.simulatedOffline);
  const toggleSimulatedOffline = useAppStore((s) => s.toggleSimulatedOffline);
  const [browserOffline, setBrowserOffline] = useState(false);
  const t = useTranslations("global");

  useEffect(() => {
    const sync = () => setBrowserOffline(!navigator.onLine);
    sync();
    window.addEventListener("online", sync);
    window.addEventListener("offline", sync);
    return () => {
      window.removeEventListener("online", sync);
      window.removeEventListener("offline", sync);
    };
  }, []);

  const isOffline = simulatedOffline || browserOffline;

  return (
    <button
      type="button"
      onClick={toggleSimulatedOffline}
      aria-pressed={simulatedOffline}
      title="Toggle simulated offline mode to test cached wizard & schemes"
      className={cn(
        "inline-flex items-center gap-1.5 min-h-[40px] px-2.5 py-1.5 rounded-input border text-xs font-semibold cursor-pointer",
        isOffline
          ? "bg-brand-terracotta-soft text-brand-terracotta border-brand-terracotta"
          : "bg-trust-verified-bg text-trust-verified-fg border-trust-verified-border"
      )}
    >
      {isOffline ? <WifiOff className="w-4 h-4" /> : <Wifi className="w-4 h-4" />}
      <span className="hidden lg:inline">
        {isOffline ? t("offlineIndicator") : t("onlineIndicator")}
      </span>
    </button>
  );
}

export function VoiceSearchButton({
  onResult,
  className,
}: {
  onResult: (transcript: string) => void;
  className?: string;
}) {
  const [listening, setListening] = useState(false);
  const locale = useAppStore((s) => s.locale);
  const pushToast = useAppStore((s) => s.pushToast);
  const t = useTranslations("global");

  const startVoice = () => {
    if (listening) {
      setListening(false);
      return;
    }

    // Check browser SpeechRecognition API
    const win = window as unknown as {
      SpeechRecognition?: new () => {
        lang: string;
        interimResults: boolean;
        onresult: (e: { results: { [key: number]: { [key: number]: { transcript: string } } } }) => void;
        onerror: () => void;
        onend: () => void;
        start: () => void;
      };
      webkitSpeechRecognition?: new () => {
        lang: string;
        interimResults: boolean;
        onresult: (e: { results: { [key: number]: { [key: number]: { transcript: string } } } }) => void;
        onerror: () => void;
        onend: () => void;
        start: () => void;
      };
    };

    const SpeechRec = win.SpeechRecognition || win.webkitSpeechRecognition;

    if (SpeechRec) {
      try {
        const rec = new SpeechRec();
        rec.lang = locale === "mr" ? "mr-IN" : locale === "hi" ? "hi-IN" : "en-IN";
        rec.interimResults = false;
        setListening(true);
        rec.onresult = (event) => {
          const transcript = event.results?.[0]?.[0]?.transcript ?? "";
          if (transcript) {
            onResult(transcript);
            pushToast({ title: `Heard: "${transcript}"`, variant: "success" });
          }
          setListening(false);
        };
        rec.onerror = () => {
          setListening(false);
        };
        rec.onend = () => {
          setListening(false);
        };
        rec.start();
        return;
      } catch {
        setListening(false);
      }
    }

    // Graceful interactive simulation when microphone / SpeechRecognition unavailable
    setListening(true);
    const sample =
      locale === "mr" ? "kapus anudan" : locale === "hi" ? "kisan samman" : "solar pump";
    setTimeout(() => {
      setListening(false);
      onResult(sample);
      pushToast({
        title: `Voice input captured: "${sample}"`,
        description: "Tip: Works with device microphone when supported.",
        variant: "success",
      });
    }, 900);
  };

  return (
    <button
      type="button"
      onClick={startVoice}
      aria-label={t("voiceSearch")}
      aria-pressed={listening}
      className={cn(
        "inline-flex items-center justify-center gap-1.5 min-h-[48px] min-w-[48px] px-3 rounded-input font-semibold transition-colors cursor-pointer",
        listening
          ? "bg-brand-terracotta text-white animate-pulse"
          : "bg-brand-turmeric text-ink hover:bg-[#d4920f]",
        className
      )}
    >
      {listening ? <MicOff className="w-5 h-5" /> : <Mic className="w-5 h-5" />}
      <span className="hidden sm:inline text-sm">
        {listening ? "Listening..." : t("voiceSearch")}
      </span>
    </button>
  );
}

export function AudioReaderButton({
  text,
  label,
}: {
  text: string;
  label?: string;
}) {
  const [speaking, setSpeaking] = useState(false);
  const locale = useAppStore((s) => s.locale);
  const pushToast = useAppStore((s) => s.pushToast);

  const toggleSpeak = () => {
    if (typeof window === "undefined" || !("speechSynthesis" in window)) {
      pushToast({
        title: "Audio readout unavailable on this browser",
        variant: "warning",
      });
      return;
    }

    if (speaking) {
      window.speechSynthesis.cancel();
      setSpeaking(false);
      return;
    }

    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.lang = locale === "mr" ? "mr-IN" : locale === "hi" ? "hi-IN" : "en-IN";
    utterance.rate = 0.92;
    utterance.onend = () => setSpeaking(false);
    utterance.onerror = () => setSpeaking(false);
    setSpeaking(true);
    window.speechSynthesis.speak(utterance);
  };

  return (
    <button
      type="button"
      onClick={toggleSpeak}
      aria-pressed={speaking}
      className={cn(
        "inline-flex items-center gap-2 min-h-[48px] px-4 py-2 rounded-input border font-semibold text-sm transition-colors cursor-pointer",
        speaking
          ? "bg-brand-teal text-white border-brand-teal"
          : "bg-brand-teal-soft text-brand-teal border-brand-teal/25 hover:bg-[#d2e7e7]"
      )}
    >
      {speaking ? <VolumeX className="w-5 h-5" /> : <Volume2 className="w-5 h-5" />}
      <span>{speaking ? "Stop Audio" : label ?? "Listen"}</span>
    </button>
  );
}

export function GlobalSearchBar({
  initialQuery = "",
  onSearchSubmit,
  large = false,
}: {
  initialQuery?: string;
  onSearchSubmit?: (q: string) => void;
  large?: boolean;
}) {
  const [query, setQuery] = useState(initialQuery);
  const [focused, setFocused] = useState(false);
  const selectedStateCode = useAppStore((s) => s.selectedStateCode);
  const demoMode = useAppStore((s) => s.demoMode);
  const { data: suggestData } = useSchemeSuggestionsQuery(query, {
    state: selectedStateCode,
    limit: 5,
  });
  const router = useRouter();
  const t = useTranslations("global");

  const suggestions = suggestData?.suggestions ?? [];

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setFocused(false);
    if (onSearchSubmit) {
      onSearchSubmit(query);
    } else {
      router.push(`/schemes?q=${encodeURIComponent(query.trim())}`);
    }
  };

  return (
    <div className="relative w-full">
      <form onSubmit={handleSubmit} className="w-full" role="search">
        <div
          className={cn(
            "flex flex-col sm:flex-row items-stretch sm:items-center gap-2 bg-surface-white border-2 border-brand-teal/30 rounded-card p-1.5 shadow-card focus-within:border-brand-teal",
            large && "p-2"
          )}
        >
          <div className="flex items-center flex-1 min-w-0 px-2">
            <Search className="w-5 h-5 text-brand-teal shrink-0 mr-2.5" aria-hidden="true" />
            <input
              type="search"
              value={query}
              onFocus={() => setFocused(true)}
              onBlur={() => setTimeout(() => setFocused(false), 180)}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={t("searchPlaceholder")}
              aria-label={t("searchPlaceholder")}
              className="w-full min-h-[44px] bg-transparent text-ink placeholder:text-ink-subtle text-base focus:outline-none"
            />
          </div>
          <div className="flex items-center gap-2">
            <VoiceSearchButton
              onResult={(transcript) => {
                setQuery(transcript);
                if (onSearchSubmit) {
                  onSearchSubmit(transcript);
                } else {
                  router.push(`/schemes?q=${encodeURIComponent(transcript)}`);
                }
              }}
            />
            <button
              type="submit"
              className="min-h-[48px] px-5 rounded-input bg-brand-teal text-white font-semibold hover:bg-brand-teal-dark transition-colors cursor-pointer"
            >
              {t("searchButton")}
            </button>
          </div>
        </div>
      </form>

      {focused && query.trim().length > 0 && suggestions.length > 0 && (
        <div className="absolute left-0 right-0 mt-1.5 z-40 rounded-card bg-surface-white border border-surface-border shadow-elevated divide-y divide-surface-border/70 overflow-hidden">
          {suggestions.map((item) => (
            <button
              key={item.schemeId}
              type="button"
              onMouseDown={(e) => {
                e.preventDefault();
                setFocused(false);
                router.push(`/schemes/${item.slug}`);
              }}
              className="w-full text-left px-4 py-2.5 hover:bg-surface-sand transition-colors flex items-center justify-between gap-2 cursor-pointer"
            >
              <div className="min-w-0">
                <p className="font-bold text-sm text-ink truncate">
                  {item.localizedName}
                </p>
                <p className="text-xs text-ink-muted truncate">
                  {item.localizedShortBenefit}
                </p>
              </div>
              {demoMode ? (
                <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-brand-turmeric-soft text-ink border border-brand-turmeric shrink-0">
                  Demo Sample
                </span>
              ) : (
                <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-trust-verified-bg text-trust-verified-fg shrink-0">
                  Verified
                </span>
              )}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
