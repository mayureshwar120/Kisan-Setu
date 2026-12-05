import { SourceResponseValidationError } from "@/integrations/government/shared/errors";
import { isAgricultureOrAlliedScheme } from "@/integrations/government/shared/normalizer";
import { collectPaginatedResults } from "@/integrations/government/shared/pagination";
import type { NormalizedExternalScheme } from "@/integrations/government/shared/provenance";
import { MySchemeHttpClient } from "./client";
import { isMySchemeConfigured } from "./config";
import { mapMySchemeBundleToNormalized } from "./mapper";
import {
  mySchemeDetailSchema,
  mySchemeDocumentSchema,
  mySchemeFaqSchema,
} from "./schemas";
import type {
  MySchemeSearchHit,
  MySchemeSearchParams,
} from "./types";
import { z } from "zod";

const mySchemeBundleInputSchema = z.object({
  detail: mySchemeDetailSchema,
  documents: z.array(mySchemeDocumentSchema).optional(),
  faqs: z.array(mySchemeFaqSchema).optional(),
  apiVersion: z.string().trim().default("v6.0.0"),
});

export class MySchemeConnectorService {
  private readonly clientFactory: () => MySchemeHttpClient;

  constructor(clientFactory?: () => MySchemeHttpClient) {
    this.clientFactory = clientFactory ?? (() => new MySchemeHttpClient());
  }

  getReadiness(env: Record<string, string | undefined> = process.env) {
    return {
      sourceSystem: "MYSCHEME" as const,
      configured: isMySchemeConfigured(env),
      authHeader: "x-api-key",
      docsUrl: "https://docs.myscheme.in/category/schemes-versioned-api",
    };
  }

  async searchAgricultureSchemes(
    params: MySchemeSearchParams & { maxPages?: number } = {}
  ): Promise<{
    items: MySchemeSearchHit[];
    pagesFetched: number;
    truncatedByMaxPages: boolean;
  }> {
    const client = this.clientFactory();
    const paginated = await collectPaginatedResults(
      async (page, limit) => {
        const res = await client.searchSchemes({
          ...params,
          page,
          limit,
        });
        return {
          items: res.items,
          totalCount: res.totalCount,
          hasMore: page * limit < res.totalCount && res.items.length > 0,
        };
      },
      {
        startPage: params.page ?? 1,
        pageSize: params.limit ?? 25,
        maxPages: params.maxPages ?? 5,
      }
    );

    const agricultureFiltered = paginated.items.filter((hit) =>
      isAgricultureOrAlliedScheme(
        `${hit.schemeName} ${hit.briefDescription ?? ""} ${hit.nodalMinistryName ?? ""}`,
        hit.schemeCategory ?? [],
        hit.tags ?? []
      )
    );

    return {
      items: agricultureFiltered,
      pagesFetched: paginated.pagesFetched,
      truncatedByMaxPages: paginated.truncatedByMaxPages,
    };
  }

  async fetchAndNormalizeSchemeBySlug(
    slug: string,
    options: { includeDocuments?: boolean; includeFaqs?: boolean } = {}
  ): Promise<NormalizedExternalScheme> {
    const client = this.clientFactory();
    const bundle = await client.fetchSchemeBundle(slug, {
      includeDocuments: options.includeDocuments ?? true,
      includeFaqs: options.includeFaqs ?? true,
    });
    return mapMySchemeBundleToNormalized(bundle);
  }

  /**
   * Validates and normalizes an explicitly provided myScheme JSON payload
   * (for dry-run previews or fixture-based ingestion without live network calls).
   */
  normalizeFromPayload(rawPayload: unknown): NormalizedExternalScheme {
    const parsed = mySchemeBundleInputSchema.safeParse(rawPayload);
    if (!parsed.success) {
      throw new SourceResponseValidationError(
        "MYSCHEME",
        parsed.error.issues.map((i) => ({
          path: i.path.join(".") || "(root)",
          message: i.message,
        }))
      );
    }

    return mapMySchemeBundleToNormalized({
      detail: parsed.data.detail,
      documents: parsed.data.documents ?? parsed.data.detail.documents ?? [],
      faqs: parsed.data.faqs ?? parsed.data.detail.faqs ?? [],
      apiVersion: parsed.data.apiVersion,
      retrievedAt: new Date(),
    });
  }
}
