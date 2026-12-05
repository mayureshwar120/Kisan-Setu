import { SourceResponseValidationError } from "@/integrations/government/shared/errors";
import type { NormalizedExternalScheme } from "@/integrations/government/shared/provenance";
import { mapMaharashtraGrToNormalized } from "./mapper";
import {
  maharashtraGrSubmissionSchema,
  type MaharashtraGrSubmission,
} from "./types";

export interface GrChangeComparison {
  changed: boolean;
  previousHash: string | null;
  newHash: string;
  diffSummary: string;
}

/**
 * Manual / steward-assisted Maharashtra Government Resolution (GR) source connector.
 * gr.maharashtra.gov.in does not provide a public REST API; this service enforces
 * official URL validation, preserves original Marathi text as authoritative, keeps
 * English translations as separate reviewable drafts, and detects document hash changes.
 */
export class MaharashtraGrConnectorService {
  getReadiness() {
    return {
      sourceSystem: "MAHARASHTRA_GR" as const,
      portalUrl: "https://gr.maharashtra.gov.in/1145/Government-Resolutions",
      accessMode: "MANUAL_STEWARD_REGISTRATION" as const,
      publicApiAvailable: false,
      unauthorizedScrapingDisabled: true,
    };
  }

  validateAndNormalize(rawInput: unknown): {
    submission: MaharashtraGrSubmission;
    normalized: NormalizedExternalScheme;
  } {
    const parsed = maharashtraGrSubmissionSchema.safeParse(rawInput);
    if (!parsed.success) {
      throw new SourceResponseValidationError(
        "MAHARASHTRA_GR",
        parsed.error.issues.map((i) => ({
          path: i.path.join(".") || "(root)",
          message: i.message,
        }))
      );
    }

    const normalized = mapMaharashtraGrToNormalized(parsed.data);
    return {
      submission: parsed.data,
      normalized,
    };
  }

  detectChange(
    previousHash: string | null | undefined,
    normalized: NormalizedExternalScheme
  ): GrChangeComparison {
    const newHash = normalized.provenance.contentHash;
    if (!previousHash) {
      return {
        changed: true,
        previousHash: null,
        newHash,
        diffSummary: `Initial Maharashtra GR registration (${normalized.officialCode ?? normalized.externalSchemeId}).`,
      };
    }

    if (previousHash === newHash) {
      return {
        changed: false,
        previousHash,
        newHash,
        diffSummary: "No content change detected against previously recorded GR hash.",
      };
    }

    return {
      changed: true,
      previousHash,
      newHash,
      diffSummary: `Updated Maharashtra GR document detected for ${normalized.officialCode ?? normalized.externalSchemeId} (hash changed).`,
    };
  }
}
