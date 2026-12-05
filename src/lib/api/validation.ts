import { z } from "zod";

export const SECTOR_SLUGS = [
  "income-support",
  "crop-insurance",
  "irrigation",
  "mechanization",
  "credit-finance",
  "horticulture",
  "soil-inputs",
  "animal-husbandry",
  "renewable-energy",
  "organic-farming",
  "marketing-storage",
  "disaster-relief",
] as const;

export const BENEFIT_TYPES = [
  "DIRECT_CASH",
  "SUBSIDY",
  "INSURANCE",
  "CREDIT_SUBVENTION",
  "INPUT_SUPPORT",
  "PENSION",
] as const;

export const SCHEME_LEVELS = ["CENTRAL", "STATE", "DISTRICT", "REGION"] as const;

export const FARMER_TYPES = [
  "MARGINAL",
  "SMALL",
  "MEDIUM_LARGE",
  "TENANT",
  "WOMAN_FARMER",
  "ALLIED_PRODUCER",
  "FPO_SHG",
] as const;

export const SCHEME_STATUSES = [
  "UPCOMING",
  "OPEN",
  "ONGOING",
  "CLOSED",
  "DISCONTINUED",
] as const;

export const COVERAGE_STATUSES = [
  "NOT_STARTED",
  "INVENTORY_COMPLETE",
  "PARTIALLY_VERIFIED",
  "CORE_VERIFIED",
  "COMPREHENSIVELY_REVIEWED",
] as const;

const optionalTrimmedString = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .optional()
    .transform((v) => (v && v.length > 0 ? v : undefined));

export const schemeListQuerySchema = z.object({
  q: optionalTrimmedString(120),
  sector: z.enum([...SECTOR_SLUGS, "ALL"]).optional(),
  category: optionalTrimmedString(64),
  benefitType: z.enum([...BENEFIT_TYPES, "ALL"]).optional(),
  level: z.enum([...SCHEME_LEVELS, "ALL"]).optional(),
  farmerType: z.enum([...FARMER_TYPES, "ALL"]).optional(),
  status: z.enum([...SCHEME_STATUSES, "ALL"]).optional(),
  state: optionalTrimmedString(16),
  district: optionalTrimmedString(32),
  deadlineOnly: z
    .enum(["true", "false"])
    .optional()
    .transform((v) => v === "true"),
  sort: z.enum(["relevance", "benefit", "deadline", "updated"]).default("relevance"),
  page: z.coerce.number().int().min(1).max(1000).default(1),
  limit: z.coerce.number().int().min(1).max(50).optional(),
  pageSize: z.coerce.number().int().min(1).max(50).optional(),
});

export type ValidatedSchemeListQuery = z.infer<typeof schemeListQuerySchema>;

export const schemeSlugParamSchema = z
  .string()
  .trim()
  .min(1, "Scheme slug is required")
  .max(160)
  .regex(/^[a-z0-9-]+$/i, "Invalid scheme slug format");

export const searchSuggestQuerySchema = z.object({
  q: optionalTrimmedString(120),
  state: optionalTrimmedString(16),
  limit: z.coerce.number().int().min(1).max(20).default(8),
});

export const statesQuerySchema = z.object({
  type: z.enum(["ALL", "STATE", "UT"]).default("ALL"),
  wave: z.coerce.number().int().min(0).max(3).optional(),
  coverageStatus: z.enum([...COVERAGE_STATUSES, "ALL"]).default("ALL"),
  q: optionalTrimmedString(80),
  includeDistricts: z
    .enum(["true", "false"])
    .default("true")
    .transform((v) => v === "true"),
});

export const coverageQuerySchema = z.object({
  state: optionalTrimmedString(16),
  snapshotDate: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, "snapshotDate must be YYYY-MM-DD")
    .optional(),
});

export const farmerWizardProfileSchema = z.object({
  name: z.string().trim().max(120).optional(),
  stateCode: z
    .string()
    .trim()
    .min(2)
    .max(8)
    .transform((v) => v.toUpperCase())
    .optional(),
  districtCode: z.string().trim().min(2).max(24).optional(),
  farmerType: z.enum(FARMER_TYPES).optional(),
  tenure: z
    .enum(["OWNER", "JOINT_FAMILY", "TENANT_SHARECROPPER", "ALLIED_ONLY"])
    .optional(),
  landRange: z
    .enum([
      "LANDLESS",
      "UP_TO_2_ACRES",
      "2_TO_5_ACRES",
      "5_TO_10_ACRES",
      "ABOVE_10_ACRES",
    ])
    .optional(),
  activities: z.array(z.string().trim().min(1).max(64)).max(25).default([]),
  socialCategory: z
    .enum(["GENERAL", "OBC", "SC", "ST", "PREFER_NOT_TO_SAY"])
    .optional(),
  gender: z
    .enum(["MALE", "FEMALE", "OTHER", "PREFER_NOT_TO_SAY"])
    .optional(),
  ageBand: z.enum(["UNDER_18", "18_TO_40", "41_TO_60", "ABOVE_60"]).optional(),
  bankStatus: z
    .enum(["YES_AADHAAR_SEEDED", "YES_NOT_SEEDED", "NO", "UNSURE"])
    .optional(),
  incomeBand: z
    .enum(["BELOW_1L", "1L_TO_2L", "2L_TO_5L", "ABOVE_5L", "PREFER_NOT_TO_SAY"])
    .optional(),
});

export const eligibilityEvaluateBodySchema = z.object({
  profile: farmerWizardProfileSchema,
  schemeSlugs: z
    .array(schemeSlugParamSchema)
    .max(50)
    .optional(),
});

export const sourceKindSchema = z.enum([
  "GAZETTE",
  "GUIDELINE",
  "PORTAL",
  "CIRCULAR",
  "OPEN_DATA",
]);

export const registerSourceBodySchema = z.object({
  title: z.string().trim().min(3).max(300),
  publisher: z.string().trim().min(2).max(200),
  kind: sourceKindSchema,
  url: z.string().trim().url().max(1000),
  docRef: z.string().trim().max(128).optional(),
  retrievedAt: z.coerce.date().optional(),
  contentHash: z.string().trim().max(128).optional(),
  archiveUri: z.string().trim().url().max(1000).optional(),
  requireAllowlisted: z.boolean().default(true),
});

export const citationEntityTypeSchema = z.enum([
  "SCHEME_VERSION",
  "ELIGIBILITY_RULE",
  "BENEFIT_FORMULA",
  "DOCUMENT_REQUIREMENT",
  "FAQ",
]);

export const recordCitationBodySchema = z.object({
  entityType: citationEntityTypeSchema,
  entityId: z.string().uuid(),
  sourceId: z.string().uuid(),
  locator: z.string().trim().max(300).optional(),
});

export const recordSourceChangeBodySchema = z.object({
  sourceId: z.string().uuid(),
  previousHash: z.string().trim().max(128).optional(),
  newHash: z.string().trim().max(128).optional(),
  diffSummary: z.string().trim().min(3).max(2000),
  diffUri: z.string().trim().url().max(1000).optional(),
});

export const triageSourceChangeBodySchema = z.object({
  changeId: z.string().uuid(),
  triageState: z.enum(["NEW", "ASSESSED", "ACTIONED", "IGNORED"]),
});

export const governmentImportPreviewBodySchema = z.discriminatedUnion(
  "sourceSystem",
  [
    z.object({
      sourceSystem: z.literal("MYSCHEME"),
      payloads: z.array(z.unknown()).min(1).max(50),
    }),
    z.object({
      sourceSystem: z.literal("MAHARASHTRA_GR"),
      submissions: z.array(z.unknown()).min(1).max(50),
    }),
  ]
);

export const governmentImportExecuteBodySchema = z.discriminatedUnion(
  "sourceSystem",
  [
    z.object({
      sourceSystem: z.literal("MYSCHEME"),
      payloads: z.array(z.unknown()).min(1).max(50),
      initialState: z.string().trim().default("UNVERIFIED"),
    }),
    z.object({
      sourceSystem: z.literal("MAHARASHTRA_GR"),
      submissions: z.array(z.unknown()).min(1).max(50),
      initialState: z.string().trim().default("UNVERIFIED"),
    }),
  ]
);

export const bulkReviewClassificationSchema = z.enum([
  "HIGH_CONFIDENCE",
  "NEEDS_REVIEW",
  "CONFLICT_DETECTED",
  "OUTDATED",
  "REJECTED",
]);

export const automatedVerifyBatchBodySchema = z.discriminatedUnion(
  "sourceSystem",
  [
    z.object({
      sourceSystem: z.literal("MYSCHEME"),
      payloads: z.array(z.unknown()).min(1).max(50),
      useAiModel: z.boolean().default(false),
      thresholds: z
        .object({
          highConfidenceMinScore: z.number().int().min(60).max(100).optional(),
          needsReviewMinScore: z.number().int().min(10).max(95).optional(),
          freshnessStaleDays: z.number().int().min(7).max(1095).optional(),
          requireZeroCriticalConflicts: z.boolean().optional(),
        })
        .optional(),
    }),
    z.object({
      sourceSystem: z.literal("MAHARASHTRA_GR"),
      submissions: z.array(z.unknown()).min(1).max(50),
      useAiModel: z.boolean().default(false),
      thresholds: z
        .object({
          highConfidenceMinScore: z.number().int().min(60).max(100).optional(),
          needsReviewMinScore: z.number().int().min(10).max(95).optional(),
          freshnessStaleDays: z.number().int().min(7).max(1095).optional(),
          requireZeroCriticalConflicts: z.boolean().optional(),
        })
        .optional(),
    }),
    z.object({
      sourceSystem: z.literal("INVENTORY"),
      entryIds: z.array(z.string().trim().min(1)).max(50).optional(),
      thresholds: z
        .object({
          highConfidenceMinScore: z.number().int().min(60).max(100).optional(),
          needsReviewMinScore: z.number().int().min(10).max(95).optional(),
          freshnessStaleDays: z.number().int().min(7).max(1095).optional(),
          requireZeroCriticalConflicts: z.boolean().optional(),
        })
        .optional(),
    }),
  ]
);

export const bulkReviewBatchBodySchema = z.object({
  decision: z.enum(["APPROVE", "REJECT"]),
  items: z
    .array(
      z.object({
        versionId: z.string().trim().min(1).max(160),
        schemeName: z.string().trim().max(300).optional(),
        classification: bulkReviewClassificationSchema,
        note: z.string().trim().max(1000).optional(),
      })
    )
    .min(1)
    .max(50),
  rejectionReason: z.string().trim().max(1000).optional(),
  approvalNote: z.string().trim().max(1000).optional(),
  expiresInDays: z.number().int().min(1).max(365).optional(),
  allowNeedsReviewOverride: z.boolean().default(false),
});

export const sourceListQuerySchema = z.object({
  kind: sourceKindSchema.optional(),
  limit: z.coerce.number().int().min(1).max(100).default(50),
  offset: z.coerce.number().int().min(0).default(0),
});

export const sourceChangesQuerySchema = z.object({
  sourceId: z.string().uuid().optional(),
  triageState: z.enum(["NEW", "ASSESSED", "ACTIONED", "IGNORED"]).optional(),
  limit: z.coerce.number().int().min(1).max(100).default(50),
});

export const sourceExpiryQuerySchema = z.object({
  withinDays: z.coerce.number().int().min(1).max(365).default(30),
  includeExpired: z
    .enum(["true", "false"])
    .default("true")
    .transform((v) => v === "true"),
});

export function searchParamsToRecord(
  searchParams: URLSearchParams
): Record<string, string> {
  const obj: Record<string, string> = {};
  searchParams.forEach((value, key) => {
    obj[key] = value;
  });
  return obj;
}
