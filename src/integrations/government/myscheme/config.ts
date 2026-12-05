import { z } from "zod";
import { MissingSourceCredentialsError } from "@/integrations/government/shared/errors";
import type { MySchemeClientConfig } from "./types";

if (typeof window !== "undefined") {
  throw new Error(
    "SECURITY_VIOLATION: myscheme/config.ts must never be imported in browser code."
  );
}

const mySchemeEnvSchema = z.object({
  MYSCHEME_API_BASE_URL: z.string().trim().url().optional(),
  MYSCHEME_API_KEY: z.string().trim().min(1).optional(),
  MYSCHEME_API_VERSION: z.string().trim().default("v6.0.0"),
  MYSCHEME_SEARCH_PATH: z.string().trim().default("/search/{version}/schemes"),
  MYSCHEME_SCHEME_DETAIL_PATH: z
    .string()
    .trim()
    .default("/schemes/{version}/public/schemes"),
  MYSCHEME_DOCUMENTS_PATH: z
    .string()
    .trim()
    .default("/schemes/{version}/public/schemes/{slug}/documents"),
  MYSCHEME_FAQS_PATH: z
    .string()
    .trim()
    .default("/schemes/{version}/public/schemes/{slug}/faqs"),
  MYSCHEME_TIMEOUT_MS: z.coerce.number().int().min(1000).max(30000).default(10000),
  MYSCHEME_MAX_RETRIES: z.coerce.number().int().min(0).max(5).default(2),
  MYSCHEME_RATE_LIMIT_MS: z.coerce.number().int().min(0).max(10000).default(250),
});

export function isMySchemeConfigured(
  env: Record<string, string | undefined> = process.env
): boolean {
  return Boolean(
    env.MYSCHEME_API_BASE_URL?.trim() && env.MYSCHEME_API_KEY?.trim()
  );
}

export function loadMySchemeConfig(
  env: Record<string, string | undefined> = process.env
): MySchemeClientConfig {
  const parsed = mySchemeEnvSchema.safeParse(env);
  if (!parsed.success) {
    throw new MissingSourceCredentialsError("MYSCHEME", [
      "MYSCHEME_API_BASE_URL",
      "MYSCHEME_API_KEY",
    ]);
  }

  const missing: string[] = [];
  if (!parsed.data.MYSCHEME_API_BASE_URL) missing.push("MYSCHEME_API_BASE_URL");
  if (!parsed.data.MYSCHEME_API_KEY) missing.push("MYSCHEME_API_KEY");
  if (missing.length > 0) {
    throw new MissingSourceCredentialsError("MYSCHEME", missing);
  }

  return {
    baseUrl: parsed.data.MYSCHEME_API_BASE_URL!.replace(/\/+$/, ""),
    apiKey: parsed.data.MYSCHEME_API_KEY!,
    apiVersion: parsed.data.MYSCHEME_API_VERSION,
    searchPath: parsed.data.MYSCHEME_SEARCH_PATH,
    schemeDetailPath: parsed.data.MYSCHEME_SCHEME_DETAIL_PATH,
    schemeDocumentsPath: parsed.data.MYSCHEME_DOCUMENTS_PATH,
    schemeFaqsPath: parsed.data.MYSCHEME_FAQS_PATH,
    timeoutMs: parsed.data.MYSCHEME_TIMEOUT_MS,
    maxRetries: parsed.data.MYSCHEME_MAX_RETRIES,
    rateLimitMinIntervalMs: parsed.data.MYSCHEME_RATE_LIMIT_MS,
  };
}
