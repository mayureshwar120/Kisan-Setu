import { NextResponse } from "next/server";
import { ZodError } from "zod";
import type { ApiErrorResponse, LocaleCode } from "@/types/domain";
import {
  ImmutableVersionError,
  MissingCitationError,
  TwoPersonRuleError,
} from "@/services/schemes/schemeService";
import {
  NonOfficialSourceUrlError,
  SourceNotFoundError,
} from "@/services/sources/sourceService";
import {
  AutoVerificationForbiddenError,
  GovernmentIntegrationError,
} from "@/integrations/government/shared/errors";
import {
  RejectionReasonRequiredError,
  UnauthorizedReviewerRoleError,
} from "@/integrations/government/shared/importService";

const SUPPORTED_LOCALES = new Set<LocaleCode>(["en", "hi", "mr"]);

export class ApiHttpError extends Error {
  readonly status: number;
  readonly code: string;
  readonly details?: unknown;

  constructor(status: number, code: string, message: string, details?: unknown) {
    super(message);
    this.name = "ApiHttpError";
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

/**
 * Parses an RFC 9110 Accept-Language header and resolves the best matching
 * supported KisanSetu locale ("en" | "hi" | "mr"), defaulting to "en".
 */
export function parseAcceptLanguage(headerValue?: string | null): LocaleCode {
  if (!headerValue || !headerValue.trim()) return "en";

  const candidates = headerValue
    .split(",")
    .map((part, index) => {
      const [rawTag, ...params] = part.trim().split(";");
      const tag = (rawTag ?? "").trim().toLowerCase();
      let q = 1.0;

      for (const param of params) {
        const [key, val] = param.trim().split("=");
        if (key?.toLowerCase() === "q" && val !== undefined) {
          const parsed = Number.parseFloat(val);
          if (!Number.isNaN(parsed) && parsed >= 0 && parsed <= 1) {
            q = parsed;
          }
        }
      }

      const baseLang = tag.split("-")[0] as LocaleCode;
      return { tag, baseLang, q, index };
    })
    .filter((c) => c.tag.length > 0 && c.q > 0)
    .sort((a, b) => (b.q !== a.q ? b.q - a.q : a.index - b.index));

  for (const candidate of candidates) {
    if (SUPPORTED_LOCALES.has(candidate.baseLang)) {
      return candidate.baseLang;
    }
    if (candidate.tag === "*") {
      return "en";
    }
  }

  return "en";
}

export function resolveRequestLocale(request: Request): LocaleCode {
  return parseAcceptLanguage(request.headers.get("accept-language"));
}

function getErrorCodeRecursive(err: unknown, depth = 0): string | undefined {
  if (!err || typeof err !== "object" || depth > 3) return undefined;
  const record = err as Record<string, unknown>;
  if (typeof record.code === "string") return record.code;

  if (Array.isArray(record.errors)) {
    for (const inner of record.errors) {
      const found = getErrorCodeRecursive(inner, depth + 1);
      if (found) return found;
    }
  }
  if (record.cause) {
    return getErrorCodeRecursive(record.cause, depth + 1);
  }
  return undefined;
}

const DB_UNAVAILABLE_CODES = new Set([
  "ECONNREFUSED",
  "ECONNRESET",
  "ENOTFOUND",
  "ETIMEDOUT",
  "EAI_AGAIN",
  "57P01",
  "57P02",
  "57P03",
  "53300",
  "42P01",
  "3D000",
  "3F000",
  "28000",
  "28P01",
  "08001",
  "08003",
  "08004",
  "08006",
]);

export function isDatabaseUnavailableError(err: unknown): boolean {
  if (!err) return false;
  const code = getErrorCodeRecursive(err);
  if (code && DB_UNAVAILABLE_CODES.has(code)) return true;

  if (err instanceof Error) {
    const msg = err.message;
    if (
      msg.includes("Invalid server environment configuration") ||
      msg.includes("DATABASE_URL") ||
      msg.includes("ECONNREFUSED") ||
      msg.includes("connect ENOTFOUND") ||
      msg.includes("Connection terminated") ||
      msg.includes("the database system is starting up") ||
      msg.includes("does not exist")
    ) {
      return true;
    }
  }
  return false;
}

export function jsonOk<T>(
  data: T,
  options?: {
    status?: number;
    locale?: LocaleCode;
    cacheControl?: string;
  }
): NextResponse<T> {
  const headers = new Headers();
  headers.set("Vary", "Accept-Language");
  headers.set("X-Content-Type-Options", "nosniff");
  if (options?.locale) {
    headers.set("Content-Language", options.locale);
  }
  if (options?.cacheControl) {
    headers.set("Cache-Control", options.cacheControl);
  }

  return NextResponse.json(data, {
    status: options?.status ?? 200,
    headers,
  });
}

export function jsonError(
  status: number,
  code: string,
  message: string,
  details?: unknown,
  locale?: LocaleCode
): NextResponse<ApiErrorResponse> {
  const headers = new Headers();
  headers.set("Vary", "Accept-Language");
  headers.set("X-Content-Type-Options", "nosniff");
  headers.set("Cache-Control", "no-store");
  if (locale) {
    headers.set("Content-Language", locale);
  }

  const body: ApiErrorResponse = {
    error: {
      code,
      message,
      ...(details !== undefined ? { details } : {}),
    },
    meta: {
      timestamp: new Date().toISOString(),
      ...(locale ? { locale } : {}),
    },
  };

  return NextResponse.json(body, { status, headers });
}

export function handleApiError(
  err: unknown,
  locale?: LocaleCode
): NextResponse<ApiErrorResponse> {
  if (err instanceof ApiHttpError) {
    return jsonError(err.status, err.code, err.message, err.details, locale);
  }

  if (err instanceof ZodError) {
    return jsonError(
      400,
      "VALIDATION_ERROR",
      "Invalid request parameters.",
      err.issues.map((issue) => ({
        path: issue.path.join(".") || "(root)",
        message: issue.message,
      })),
      locale
    );
  }

  if (err instanceof TwoPersonRuleError) {
    return jsonError(409, err.code, err.message, undefined, locale);
  }

  if (err instanceof ImmutableVersionError) {
    return jsonError(409, err.code, err.message, undefined, locale);
  }

  if (err instanceof MissingCitationError) {
    return jsonError(422, err.code, err.message, undefined, locale);
  }

  if (err instanceof NonOfficialSourceUrlError) {
    return jsonError(
      422,
      err.code,
      err.message,
      { hostname: err.hostname },
      locale
    );
  }

  if (err instanceof SourceNotFoundError) {
    return jsonError(404, err.code, err.message, undefined, locale);
  }

  if (err instanceof AutoVerificationForbiddenError) {
    return jsonError(400, err.code, err.message, undefined, locale);
  }

  if (err instanceof UnauthorizedReviewerRoleError) {
    return jsonError(403, err.code, err.message, undefined, locale);
  }

  if (err instanceof RejectionReasonRequiredError) {
    return jsonError(400, err.code, err.message, undefined, locale);
  }

  if (err instanceof GovernmentIntegrationError) {
    return jsonError(
      err.statusCode ?? 502,
      err.code,
      err.message,
      undefined,
      locale
    );
  }

  if (isDatabaseUnavailableError(err)) {
    return jsonError(
      503,
      "DATABASE_UNAVAILABLE",
      "Database service is not configured or currently unreachable.",
      undefined,
      locale
    );
  }

  if (
    err instanceof Error &&
    err.message.startsWith("SECURITY_CONFIGURATION_ERROR:")
  ) {
    return jsonError(
      503,
      "AUTH_NOT_CONFIGURED",
      "Authentication is not configured on this server yet.",
      undefined,
      locale
    );
  }

  return jsonError(
    500,
    "INTERNAL_SERVER_ERROR",
    "An unexpected server error occurred.",
    undefined,
    locale
  );
}
