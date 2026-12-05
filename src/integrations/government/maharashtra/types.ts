import { z } from "zod";
import { BENEFIT_TYPES, SECTOR_SLUGS } from "@/lib/api/validation";

const OFFICIAL_MAHARASHTRA_DOMAINS = [
  "gr.maharashtra.gov.in",
  "krishi.maharashtra.gov.in",
  "mahadbt.maharashtra.gov.in",
  "mahapocra.gov.in",
  "ahd.maharashtra.gov.in",
  "maharashtra.gov.in",
] as const;

export function isOfficialMaharashtraGrUrl(rawUrl: string): {
  allowed: boolean;
  hostname: string;
} {
  try {
    const parsed = new URL(rawUrl.trim());
    if (parsed.protocol !== "https:") {
      return { allowed: false, hostname: parsed.hostname.toLowerCase() };
    }
    const host = parsed.hostname.toLowerCase();
    const allowed = OFFICIAL_MAHARASHTRA_DOMAINS.some(
      (domain) => host === domain || host.endsWith(`.${domain}`)
    );
    return { allowed, hostname: host };
  } catch {
    return { allowed: false, hostname: "" };
  }
}

export const maharashtraGrSubmissionSchema = z.object({
  grCode: z.string().trim().min(3).max(96),
  officialUrl: z.string().trim().url().max(1000),
  pdfUrl: z.string().trim().url().max(1000).optional(),
  departmentNameEn: z.string().trim().min(2).max(200),
  departmentNameMr: z.string().trim().min(2).max(200).optional(),
  titleMr: z.string().trim().min(3).max(400),
  summaryMr: z.string().trim().min(10).max(4000),
  bodyMr: z.string().trim().min(10).max(20000).optional(),
  publishedDate: z
    .string()
    .regex(
      /^(?:\d{4}-\d{2}-\d{2}|UNKNOWN)$/,
      "publishedDate must be YYYY-MM-DD or UNKNOWN"
    ),
  retrievedAt: z.coerce.date().optional(),
  englishTranslation: z
    .object({
      titleEn: z.string().trim().min(3).max(400).optional(),
      summaryEn: z.string().trim().min(10).max(4000).optional(),
      shortBenefitEn: z.string().trim().max(400).optional(),
      whoIsItForEn: z.string().trim().max(1000).optional(),
      eligibilityEn: z.string().trim().max(2000).optional(),
      documentsEn: z.array(z.string().trim().min(1)).max(30).optional(),
      applicationStepsEn: z.array(z.string().trim().min(1)).max(20).optional(),
    })
    .optional(),
  hindiTranslation: z
    .object({
      titleHi: z.string().trim().min(3).max(400).optional(),
      summaryHi: z.string().trim().min(10).max(4000).optional(),
    })
    .optional(),
  sectors: z.array(z.enum(SECTOR_SLUGS)).max(6).optional(),
  benefitType: z.enum(BENEFIT_TYPES).optional(),
  maxBenefitInr: z.number().int().nonnegative().optional(),
  districtCodes: z.array(z.string().trim().min(2).max(24)).max(40).optional(),
  tags: z.array(z.string().trim().min(1).max(64)).max(25).optional(),
  documentContentHash: z.string().trim().max(128).optional(),
  documentFileName: z.string().trim().max(255).optional(),
  documentTextExtract: z.string().trim().max(20000).optional(),
  applicationDeadlines: z.string().trim().max(300).optional(),
  exclusionConditions: z.array(z.string().trim().min(1)).max(20).optional(),
  helpline: z.string().trim().max(120).optional(),
  archiveUri: z.string().trim().url().max(1000).optional(),
});

export type MaharashtraGrSubmission = z.infer<
  typeof maharashtraGrSubmissionSchema
>;
