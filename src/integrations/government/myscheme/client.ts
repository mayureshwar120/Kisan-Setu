import { z } from "zod";
import {
  GovernmentIntegrationError,
  SourceAuthorizationError,
  SourceRateLimitError,
  SourceResponseValidationError,
  SourceTimeoutError,
} from "@/integrations/government/shared/errors";
import { SyncActivityLogger } from "@/integrations/government/shared/sync-logger";
import { loadMySchemeConfig } from "./config";
import {
  mySchemeDetailSchema,
  mySchemeDocumentsResponseSchema,
  mySchemeFaqsResponseSchema,
  mySchemeSearchPayloadSchema,
} from "./schemas";
import type {
  MySchemeBundle,
  MySchemeClientConfig,
  MySchemeDocument,
  MySchemeFaq,
  MySchemeSchemeDetail,
  MySchemeSearchParams,
  MySchemeSearchPayload,
} from "./types";

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function parseRetryAfterMs(headerVal: string | null): number {
  if (!headerVal) return 1000;
  const seconds = Number(headerVal);
  if (!Number.isNaN(seconds) && seconds >= 0) {
    return Math.min(seconds * 1000, 30000);
  }
  const dateMs = Date.parse(headerVal);
  if (!Number.isNaN(dateMs)) {
    return Math.min(Math.max(0, dateMs - Date.now()), 30000);
  }
  return 1000;
}

export class MySchemeHttpClient {
  private readonly config: MySchemeClientConfig;
  private readonly fetchFn: typeof fetch;
  private readonly logger: SyncActivityLogger;
  private lastRequestAt = 0;

  constructor(options: {
    config?: MySchemeClientConfig;
    fetchFn?: typeof fetch;
    logger?: SyncActivityLogger;
    env?: Record<string, string | undefined>;
  } = {}) {
    this.config = options.config ?? loadMySchemeConfig(options.env);
    this.fetchFn = options.fetchFn ?? fetch;
    this.logger = options.logger ?? new SyncActivityLogger();
  }

  getLogger(): SyncActivityLogger {
    return this.logger;
  }

  private async enforceRateLimit(): Promise<void> {
    if (this.config.rateLimitMinIntervalMs <= 0) return;
    const elapsed = Date.now() - this.lastRequestAt;
    if (elapsed < this.config.rateLimitMinIntervalMs) {
      await sleep(this.config.rateLimitMinIntervalMs - elapsed);
    }
    this.lastRequestAt = Date.now();
  }

  private buildUrl(pathTemplate: string, replacements: Record<string, string> = {}): URL {
    let resolvedPath = pathTemplate.replace(
      "{version}",
      encodeURIComponent(this.config.apiVersion)
    );
    for (const [k, v] of Object.entries(replacements)) {
      resolvedPath = resolvedPath.replace(`{${k}}`, encodeURIComponent(v));
    }
    return new URL(`${this.config.baseUrl}${resolvedPath}`);
  }

  private async requestJson<T>(
    url: URL,
    schema: z.ZodType<T, z.ZodTypeDef, unknown>
  ): Promise<T> {
    let attempt = 0;

    while (true) {
      attempt += 1;
      await this.enforceRateLimit();

      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), this.config.timeoutMs);

      try {
        const res = await this.fetchFn(url.toString(), {
          method: "GET",
          headers: {
            Accept: "application/json",
            "Content-Type": "application/json",
            "x-api-key": this.config.apiKey,
          },
          signal: controller.signal,
        });

        clearTimeout(timer);

        if (res.status === 401 || res.status === 403) {
          this.logger.log("ERROR", "MYSCHEME", "Authorization rejected", {
            statusCode: res.status,
            pathname: url.pathname,
          });
          throw new SourceAuthorizationError("MYSCHEME", res.status);
        }

        if (res.status === 429) {
          const retryAfterMs = parseRetryAfterMs(res.headers.get("retry-after"));
          this.logger.log("WARN", "MYSCHEME", "Rate limit received", {
            attempt,
            retryAfterMs,
            pathname: url.pathname,
          });
          if (attempt <= this.config.maxRetries) {
            await sleep(retryAfterMs);
            continue;
          }
          throw new SourceRateLimitError("MYSCHEME", retryAfterMs);
        }

        if (res.status >= 500) {
          this.logger.log("WARN", "MYSCHEME", "Upstream server error", {
            statusCode: res.status,
            attempt,
            pathname: url.pathname,
          });
          if (attempt <= this.config.maxRetries) {
            await sleep(Math.min(250 * 2 ** (attempt - 1), 5000));
            continue;
          }
          throw new GovernmentIntegrationError({
            code: "UPSTREAM_SERVER_ERROR",
            message: `MYSCHEME upstream returned HTTP ${res.status}.`,
            sourceSystem: "MYSCHEME",
            statusCode: res.status,
            retryable: true,
          });
        }

        if (!res.ok) {
          throw new GovernmentIntegrationError({
            code: "UPSTREAM_CLIENT_ERROR",
            message: `MYSCHEME returned HTTP ${res.status}.`,
            sourceSystem: "MYSCHEME",
            statusCode: res.status,
            retryable: false,
          });
        }

        let raw: unknown;
        try {
          raw = await res.json();
        } catch {
          throw new SourceResponseValidationError("MYSCHEME", [
            { path: "(root)", message: "Response body is not valid JSON." },
          ]);
        }

        const parsed = schema.safeParse(raw);
        if (!parsed.success) {
          throw new SourceResponseValidationError(
            "MYSCHEME",
            parsed.error.issues.map((i) => ({
              path: i.path.join(".") || "(root)",
              message: i.message,
            }))
          );
        }

        this.logger.log("INFO", "MYSCHEME", "Request succeeded", {
          pathname: url.pathname,
          attempt,
        });
        return parsed.data;
      } catch (err) {
        clearTimeout(timer);
        if (err instanceof Error && err.name === "AbortError") {
          if (attempt <= this.config.maxRetries) {
            await sleep(Math.min(250 * 2 ** (attempt - 1), 5000));
            continue;
          }
          throw new SourceTimeoutError("MYSCHEME", this.config.timeoutMs);
        }
        if (err instanceof GovernmentIntegrationError) {
          throw err;
        }
        if (attempt <= this.config.maxRetries) {
          await sleep(Math.min(250 * 2 ** (attempt - 1), 5000));
          continue;
        }
        throw new GovernmentIntegrationError({
          code: "NETWORK_ERROR",
          message: "Failed to communicate with MYSCHEME API.",
          sourceSystem: "MYSCHEME",
          retryable: true,
        });
      }
    }
  }

  async searchSchemes(
    params: MySchemeSearchParams
  ): Promise<MySchemeSearchPayload> {
    const url = this.buildUrl(this.config.searchPath);
    if (params.q) url.searchParams.set("q", params.q);
    if (params.lang) url.searchParams.set("lang", params.lang);
    if (params.beneficiaryState) {
      url.searchParams.set("beneficiaryState", params.beneficiaryState);
    }
    if (params.benefitTypes?.length) {
      url.searchParams.set("benefitTypes", params.benefitTypes.join(","));
    }
    if (params.limit !== undefined) {
      url.searchParams.set("limit", String(Math.min(params.limit, 100)));
    }
    if (params.page !== undefined) {
      url.searchParams.set("page", String(params.page));
    }
    if (params.sort) {
      url.searchParams.set("sort", params.sort);
    }

    return this.requestJson(url, mySchemeSearchPayloadSchema);
  }

  async getSchemeDetail(
    slug: string,
    lang: "en" | "hi" = "en"
  ): Promise<MySchemeSchemeDetail> {
    const url = this.buildUrl(this.config.schemeDetailPath, { slug });
    url.searchParams.set("slug", slug);
    url.searchParams.set("lang", lang);
    return this.requestJson(url, mySchemeDetailSchema);
  }

  async getSchemeDocuments(slug: string): Promise<MySchemeDocument[]> {
    const url = this.buildUrl(this.config.schemeDocumentsPath, { slug });
    const res = await this.requestJson(url, mySchemeDocumentsResponseSchema);
    return res.documents;
  }

  async getSchemeFaqs(slug: string): Promise<MySchemeFaq[]> {
    const url = this.buildUrl(this.config.schemeFaqsPath, { slug });
    const res = await this.requestJson(url, mySchemeFaqsResponseSchema);
    return res.faqs;
  }

  async fetchSchemeBundle(
    slug: string,
    options: { includeDocuments?: boolean; includeFaqs?: boolean } = {}
  ): Promise<MySchemeBundle> {
    const detail = await this.getSchemeDetail(slug);
    const documents =
      detail.documents ??
      (options.includeDocuments ? await this.getSchemeDocuments(slug) : []);
    const faqs =
      detail.faqs ??
      (options.includeFaqs ? await this.getSchemeFaqs(slug) : []);

    return {
      detail,
      documents,
      faqs,
      apiVersion: this.config.apiVersion,
      retrievedAt: new Date(),
    };
  }
}
