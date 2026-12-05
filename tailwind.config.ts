import type { Config } from "tailwindcss";

const config: Config = {
  content: [
    "./src/pages/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/components/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/features/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/app/**/*.{js,ts,jsx,tsx,mdx}",
  ],
  theme: {
    extend: {
      colors: {
        brand: {
          teal: "var(--color-brand-teal)",
          "teal-dark": "var(--color-brand-teal-dark)",
          "teal-soft": "var(--color-brand-teal-soft)",
          turmeric: "var(--color-brand-turmeric)",
          "turmeric-soft": "var(--color-brand-turmeric-soft)",
          terracotta: "var(--color-brand-terracotta)",
          "terracotta-soft": "var(--color-brand-terracotta-soft)",
        },
        surface: {
          sand: "var(--color-surface-sand)",
          white: "var(--color-surface-white)",
          muted: "var(--color-surface-muted)",
          border: "var(--color-surface-border)",
        },
        ink: {
          DEFAULT: "var(--color-ink-primary)",
          muted: "var(--color-ink-muted)",
          subtle: "var(--color-ink-subtle)",
        },
        trust: {
          "verified-bg": "var(--color-trust-verified-bg)",
          "verified-fg": "var(--color-trust-verified-fg)",
          "verified-border": "var(--color-trust-verified-border)",
          "preliminary-bg": "var(--color-trust-preliminary-bg)",
          "preliminary-fg": "var(--color-trust-preliminary-fg)",
          "preliminary-border": "var(--color-trust-preliminary-border)",
          "estimate-bg": "var(--color-trust-estimate-bg)",
          "estimate-fg": "var(--color-trust-estimate-fg)",
          "estimate-border": "var(--color-trust-estimate-border)",
          "self-bg": "var(--color-trust-self-bg)",
          "self-fg": "var(--color-trust-self-fg)",
          "self-border": "var(--color-trust-self-border)",
          "live-bg": "var(--color-trust-live-bg)",
          "live-fg": "var(--color-trust-live-fg)",
          "live-border": "var(--color-trust-live-border)",
        },
      },
      fontFamily: {
        sans: ["Mukta", "Noto Sans Devanagari", "Nirmala UI", "system-ui", "sans-serif"],
      },
      borderRadius: {
        input: "8px",
        card: "16px",
        sheet: "24px",
      },
      boxShadow: {
        card: "0 1px 3px rgba(28, 35, 33, 0.06), 0 4px 12px rgba(28, 35, 33, 0.04)",
        elevated: "0 8px 24px rgba(28, 35, 33, 0.09), 0 2px 6px rgba(28, 35, 33, 0.05)",
      },
    },
  },
  plugins: [],
};

export default config;
