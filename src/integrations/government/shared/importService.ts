import { and, desc, eq } from "drizzle-orm";
import type { NodePgDatabase } from "drizzle-orm/node-postgres";
import { getDb, schema } from "@/db";
import {
  citations,
  departments,
  externalSchemeRecords,
  importAuditItems,
  officialLinks,
  schemes,
  schemeSectors,
  schemeTranslations,
  schemeVersions,
  sectors,
  sourceChanges,
  sources,
  syncRuns,
} from "@/db/schema";
import type { FieldReviewEntry } from "@/db/schema/schemes";
import {
  ImmutableVersionError,
  MissingCitationError,
  TwoPersonRuleError,
} from "@/services/schemes/schemeService";
import {
  detectSchemeDuplicates,
  type DuplicateDetectionReport,
  type ExistingSchemeIndexEntry,
} from "./deduplication";
import {
  AutoVerificationForbiddenError,
  type ExternalSourceSystem,
} from "./errors";
import type { NormalizedExternalScheme } from "./provenance";

export type AllowedImportInitialState = "UNVERIFIED" | "UNDER_REVIEW";

export interface SyncRunRecord {
  id: string;
  sourceSystem: ExternalSourceSystem;
  status: "RUNNING" | "COMPLETED" | "PARTIAL" | "FAILED" | "DRY_RUN";
  mode: "IMPORT" | "DRY_RUN";
  triggeredBy: string;
  fetchedCount: number;
  createdCount: number;
  updatedCount: number;
  skippedCount: number;
  duplicateCount: number;
  errorCount: number;
  summary: Record<string, unknown>;
  errorMessage: string | null;
  startedAt: Date;
  finishedAt: Date | null;
}

export interface ImportAuditItemResult {
  externalSchemeId: string;
  schemeId: string | null;
  versionId: string | null;
  sourceId: string | null;
  action:
    | "CREATED_UNVERIFIED"
    | "NEW_VERSION_UNVERIFIED"
    | "UNCHANGED_SKIPPED"
    | "DUPLICATE_FLAGGED"
    | "FAILED";
  verificationState: "UNVERIFIED" | "UNDER_REVIEW" | null;
  deduplication: DuplicateDetectionReport;
  diffSummary?: string;
  errorMessage?: string;
}

export interface SchemeVersionHistoryItem {
  versionId: string;
  schemeId: string;
  versionNo: string;
  verificationState: string;
  createdBy: string;
  reviewedBy: string | null;
  verifiedAt: Date | null;
  expiresAt: Date | null;
  rejectionReason: string | null;
  fieldReviews: FieldReviewEntry[];
  previousVersionId: string | null;
  isImmutable: boolean;
  createdAt: Date;
}

export interface ImportPipelineRepository {
  listExistingSchemeIndex(): Promise<ExistingSchemeIndexEntry[]>;
  createSyncRun(input: {
    sourceSystem: ExternalSourceSystem;
    mode: "IMPORT" | "DRY_RUN";
    triggeredBy: string;
    fetchedCount: number;
  }): Promise<SyncRunRecord>;
  finishSyncRun(
    syncRunId: string,
    patch: {
      status: SyncRunRecord["status"];
      createdCount: number;
      updatedCount: number;
      skippedCount: number;
      duplicateCount: number;
      errorCount: number;
      summary: Record<string, unknown>;
      errorMessage?: string;
    }
  ): Promise<SyncRunRecord>;
  listSyncRuns(limit?: number): Promise<SyncRunRecord[]>;
  createImportedSchemeRecord(input: {
    normalized: NormalizedExternalScheme;
    initialState: AllowedImportInitialState;
    triggeredBy: string;
  }): Promise<{
    schemeId: string;
    versionId: string;
    sourceId: string;
    externalRecordId: string;
  }>;
  createNewVersionForMatchedScheme(input: {
    matchedSchemeId: string;
    previousVersionId: string | null;
    normalized: NormalizedExternalScheme;
    initialState: AllowedImportInitialState;
    triggeredBy: string;
    diffSummary: string;
  }): Promise<{
    schemeId: string;
    versionId: string;
    sourceId: string;
  }>;
  recordAuditItem(input: {
    syncRunId: string;
    sourceId?: string | null;
    schemeId?: string | null;
    versionId?: string | null;
    externalSchemeId: string;
    action: ImportAuditItemResult["action"];
    duplicateMatches: Record<string, unknown>[];
    diffSummary?: string;
    errorMessage?: string;
  }): Promise<void>;
  getVersionById(versionId: string): Promise<SchemeVersionHistoryItem | null>;
  countVersionCitations(versionId: string): Promise<number>;
  updateVersionState(input: {
    versionId: string;
    verificationState: "UNVERIFIED" | "UNDER_REVIEW" | "VERIFIED" | "WITHDRAWN";
    reviewedBy?: string | null;
    verifiedAt?: Date | null;
    expiresAt?: Date | null;
    isImmutable?: boolean;
    rejectionReason?: string | null;
    fieldReviews?: FieldReviewEntry[];
    setSchemeCurrentVersionId?: { schemeId: string; versionId: string };
  }): Promise<SchemeVersionHistoryItem>;
  listSchemeVersionHistory(schemeId: string): Promise<SchemeVersionHistoryItem[]>;
}

export class UnauthorizedReviewerRoleError extends Error {
  readonly code = "FORBIDDEN";
  constructor(role: string) {
    super(
      `Role "${role}" is not permitted to approve or reject imported schemes. Only REVIEWER or NATIONAL_LEAD may review.`
    );
    this.name = "UnauthorizedReviewerRoleError";
  }
}

export class RejectionReasonRequiredError extends Error {
  readonly code = "REJECTION_REASON_REQUIRED";
  constructor() {
    super("A rejection reason is required when rejecting an imported scheme version.");
    this.name = "RejectionReasonRequiredError";
  }
}

function buildUniqueSlug(baseSlug: string, existingSlugs: Set<string>): string {
  if (!existingSlugs.has(baseSlug)) return baseSlug;
  let counter = 2;
  while (existingSlugs.has(`${baseSlug}-${counter}`)) {
    counter += 1;
  }
  return `${baseSlug}-${counter}`;
}

function incrementVersionNo(existingVersionNo?: string | null): string {
  if (!existingVersionNo) return "v1.0";
  const match = /^v(\d+)(?:\.(\d+))?$/i.exec(existingVersionNo.trim());
  if (!match) return `v${Date.now()}`;
  const major = Number(match[1]);
  const minor = Number(match[2] ?? "0");
  return `v${major}.${minor + 1}`;
}

export class DrizzleImportPipelineRepository implements ImportPipelineRepository {
  private readonly getDatabase: () => NodePgDatabase<typeof schema>;

  constructor(getDatabase: () => NodePgDatabase<typeof schema> = getDb) {
    this.getDatabase = getDatabase;
  }

  async listExistingSchemeIndex(): Promise<ExistingSchemeIndexEntry[]> {
    const db = this.getDatabase();

    const [schemeRows, extRows, versionRows] = await Promise.all([
      db
        .select({
          schemeId: schemes.id,
          slug: schemes.slug,
          level: schemes.level,
          stateCode: schemes.stateCode,
          currentVersionId: schemes.currentVersionId,
        })
        .from(schemes),
      db.select().from(externalSchemeRecords),
      db
        .select({
          versionId: schemeVersions.id,
          schemeId: schemeVersions.schemeId,
          versionNo: schemeVersions.versionNo,
          verificationState: schemeVersions.verificationState,
          isImmutable: schemeVersions.isImmutable,
          createdAt: schemeVersions.createdAt,
        })
        .from(schemeVersions)
        .orderBy(desc(schemeVersions.createdAt)),
    ]);

    const translationRows = await db.select().from(schemeTranslations);

    return schemeRows.map((sch) => {
      const ext = extRows.find((e) => e.schemeId === sch.schemeId);
      const latestVer =
        versionRows.find((v) => v.versionId === sch.currentVersionId) ??
        versionRows.find((v) => v.schemeId === sch.schemeId);
      const enTr = latestVer
        ? translationRows.find(
            (t) => t.versionId === latestVer.versionId && t.lang === "en"
          )
        : undefined;
      const mrTr = latestVer
        ? translationRows.find(
            (t) => t.versionId === latestVer.versionId && t.lang === "mr"
          )
        : undefined;

      const titleEn = enTr?.title ?? sch.slug;
      return {
        schemeId: sch.schemeId,
        slug: sch.slug,
        schemeNameEn: titleEn,
        schemeNameMr: mrTr?.title,
        normalizedName:
          ext?.normalizedName ?? titleEn.toLowerCase().replace(/\s+/g, " ").trim(),
        level: sch.level,
        stateCode: sch.stateCode,
        sourceSystem: ext?.sourceSystem ?? null,
        externalSchemeId: ext?.externalSchemeId ?? null,
        sourceUrl: ext?.sourceUrl ?? null,
        latestVersionId: latestVer?.versionId ?? null,
        latestVersionNo: latestVer?.versionNo ?? null,
        latestVerificationState: latestVer?.verificationState ?? null,
        isImmutable: latestVer?.isImmutable ?? false,
        latestContentHash: ext?.latestContentHash ?? null,
      };
    });
  }

  async createSyncRun(input: {
    sourceSystem: ExternalSourceSystem;
    mode: "IMPORT" | "DRY_RUN";
    triggeredBy: string;
    fetchedCount: number;
  }): Promise<SyncRunRecord> {
    const db = this.getDatabase();
    const [row] = await db
      .insert(syncRuns)
      .values({
        sourceSystem: input.sourceSystem,
        mode: input.mode,
        status: input.mode === "DRY_RUN" ? "DRY_RUN" : "RUNNING",
        triggeredBy: input.triggeredBy,
        fetchedCount: input.fetchedCount,
      })
      .returning();

    return {
      ...row!,
      mode: row!.mode as "IMPORT" | "DRY_RUN",
    };
  }

  async finishSyncRun(
    syncRunId: string,
    patch: {
      status: SyncRunRecord["status"];
      createdCount: number;
      updatedCount: number;
      skippedCount: number;
      duplicateCount: number;
      errorCount: number;
      summary: Record<string, unknown>;
      errorMessage?: string;
    }
  ): Promise<SyncRunRecord> {
    const db = this.getDatabase();
    const [row] = await db
      .update(syncRuns)
      .set({
        status: patch.status,
        createdCount: patch.createdCount,
        updatedCount: patch.updatedCount,
        skippedCount: patch.skippedCount,
        duplicateCount: patch.duplicateCount,
        errorCount: patch.errorCount,
        summary: patch.summary,
        errorMessage: patch.errorMessage ?? null,
        finishedAt: new Date(),
      })
      .where(eq(syncRuns.id, syncRunId))
      .returning();

    return {
      ...row!,
      mode: row!.mode as "IMPORT" | "DRY_RUN",
    };
  }

  async listSyncRuns(limit = 20): Promise<SyncRunRecord[]> {
    const db = this.getDatabase();
    const rows = await db
      .select()
      .from(syncRuns)
      .orderBy(desc(syncRuns.startedAt))
      .limit(limit);
    return rows.map((r) => ({ ...r, mode: r.mode as "IMPORT" | "DRY_RUN" }));
  }

  async createImportedSchemeRecord(input: {
    normalized: NormalizedExternalScheme;
    initialState: AllowedImportInitialState;
    triggeredBy: string;
  }) {
    const db = this.getDatabase();
    const { normalized, initialState, triggeredBy } = input;

    return db.transaction(async (tx) => {
      const [sourceRow] = await tx
        .insert(sources)
        .values({
          title: normalized.provenance.sourceTitle,
          publisher: normalized.provenance.publisher,
          kind: normalized.provenance.sourceKind,
          sourceSystem: normalized.sourceSystem,
          url: normalized.provenance.sourceUrl,
          docRef: normalized.provenance.docRef ?? null,
          publishedAt: normalized.provenance.sourcePublishedAt
            ? new Date(normalized.provenance.sourcePublishedAt)
            : null,
          retrievedAt: new Date(normalized.provenance.retrievedAt),
          contentHash: normalized.provenance.contentHash,
        })
        .returning();

      const existingLink = await tx
        .select()
        .from(officialLinks)
        .where(eq(officialLinks.url, normalized.provenance.sourceUrl))
        .limit(1);

      const linkRow =
        existingLink[0] ??
        (
          await tx
            .insert(officialLinks)
            .values({
              url: normalized.provenance.sourceUrl,
              domain: normalized.officialDepartmentDomain,
              allowlisted: normalized.provenance.allowlisted,
              lastCheckedAt: new Date(),
              health: "OK",
            })
            .returning()
        )[0]!;

      // Resolve or create department
      const deptSlug = `${normalized.sourceSystem.toLowerCase()}-${normalized.officialDepartmentDomain.replace(/[^a-z0-9]+/gi, "-")}`.slice(
        0,
        90
      );
      const existingDept = await tx
        .select()
        .from(departments)
        .where(eq(departments.slug, deptSlug))
        .limit(1);

      const deptRow =
        existingDept[0] ??
        (
          await tx
            .insert(departments)
            .values({
              slug: deptSlug,
              nameEn: normalized.departmentName.en,
              nameHi: normalized.departmentName.hi,
              nameMr: normalized.departmentName.mr,
              level: normalized.jurisdiction.level,
              stateCode: normalized.jurisdiction.stateCode ?? null,
              officialDomain: normalized.officialDepartmentDomain,
            })
            .returning()
        )[0]!;

      const existingSlugs = new Set(
        (await tx.select({ slug: schemes.slug }).from(schemes)).map(
          (s) => s.slug
        )
      );
      const uniqueSlug = buildUniqueSlug(normalized.proposedSlug, existingSlugs);

      const [schemeRow] = await tx
        .insert(schemes)
        .values({
          slug: uniqueSlug,
          officialCode: normalized.officialCode ?? null,
          level: normalized.jurisdiction.level,
          stateCode: normalized.jurisdiction.stateCode ?? null,
          departmentId: deptRow.id,
          status: "UPCOMING",
          benefitType: normalized.benefitType,
          targetFarmerTypes: [],
          maxBenefitInr: normalized.maxBenefitInr,
          officialLinkId: linkRow.id,
          currentVersionId: null, // NEVER published until two-person review approves
          tags: normalized.tags,
        })
        .returning();

      if (normalized.sectors.length > 0) {
        const sectorRows = await tx.select().from(sectors);
        const matchingSectorIds = sectorRows
          .filter((s) => normalized.sectors.includes(s.slug as never))
          .map((s) => s.id);
        if (matchingSectorIds.length > 0) {
          await tx.insert(schemeSectors).values(
            matchingSectorIds.map((sectorId) => ({
              schemeId: schemeRow!.id,
              sectorId,
            }))
          );
        }
      }

      const effectiveFrom = (
        normalized.provenance.sourcePublishedAt ??
        normalized.provenance.importedAt
      ).slice(0, 10);

      const [versionRow] = await tx
        .insert(schemeVersions)
        .values({
          schemeId: schemeRow!.id,
          versionNo: "v1.0",
          verificationState: initialState,
          effectiveFrom,
          changeNote: {
            en: `Imported from ${normalized.sourceSystem} (${normalized.externalSchemeId}) — unverified draft`,
            hi: `${normalized.sourceSystem} से आयातित — सत्यापन लंबित`,
            mr: `${normalized.sourceSystem} मधून आयात — पडताळणी प्रलंबित`,
          },
          content: {
            provenance: normalized.provenance,
            eligibilitySummary: normalized.eligibilitySummary,
            eligibilityCriteria: normalized.eligibilityCriteria,
            documents: normalized.documents,
            applicationSteps: normalized.applicationSteps,
            faqs: normalized.faqs,
            benefitsBreakdown: normalized.benefitsBreakdown,
            rawPayload: normalized.rawPayload,
          },
          primarySourceId: sourceRow!.id,
          createdBy: triggeredBy,
          isImmutable: false,
        })
        .returning();

      await tx.insert(schemeTranslations).values([
        {
          versionId: versionRow!.id,
          lang: "en",
          title: normalized.name.en,
          shortBenefit: normalized.shortBenefit.en,
          summary30Sec: normalized.summary30Sec.en,
          whoIsItFor: normalized.whoIsItFor.en,
          reviewState: "DRAFT",
        },
        {
          versionId: versionRow!.id,
          lang: "hi",
          title: normalized.name.hi,
          shortBenefit: normalized.shortBenefit.hi,
          summary30Sec: normalized.summary30Sec.hi,
          whoIsItFor: normalized.whoIsItFor.hi,
          reviewState: "DRAFT",
        },
        {
          versionId: versionRow!.id,
          lang: "mr",
          title: normalized.name.mr,
          shortBenefit: normalized.shortBenefit.mr,
          summary30Sec: normalized.summary30Sec.mr,
          whoIsItFor: normalized.whoIsItFor.mr,
          reviewState:
            normalized.provenance.authoritativeLanguage === "mr"
              ? "IN_REVIEW"
              : "DRAFT",
        },
      ]);

      await tx.insert(citations).values({
        entityType: "SCHEME_VERSION",
        entityId: versionRow!.id,
        sourceId: sourceRow!.id,
        locator:
          normalized.provenance.docRef ?? normalized.provenance.sourceUrl,
      });

      const [extRecord] = await tx
        .insert(externalSchemeRecords)
        .values({
          sourceSystem: normalized.sourceSystem,
          externalSchemeId: normalized.externalSchemeId,
          sourceUrl: normalized.provenance.sourceUrl,
          normalizedName: normalized.normalizedName,
          schemeId: schemeRow!.id,
          latestVersionId: versionRow!.id,
          latestContentHash: normalized.provenance.contentHash,
          sourcePublishedAt: normalized.provenance.sourcePublishedAt
            ? new Date(normalized.provenance.sourcePublishedAt)
            : null,
          retrievedAt: new Date(normalized.provenance.retrievedAt),
          rawPayload: normalized.rawPayload,
          provenance: normalized.provenance as unknown as Record<string, unknown>,
        })
        .returning();

      return {
        schemeId: schemeRow!.id,
        versionId: versionRow!.id,
        sourceId: sourceRow!.id,
        externalRecordId: extRecord!.id,
      };
    });
  }

  async createNewVersionForMatchedScheme(input: {
    matchedSchemeId: string;
    previousVersionId: string | null;
    normalized: NormalizedExternalScheme;
    initialState: AllowedImportInitialState;
    triggeredBy: string;
    diffSummary: string;
  }) {
    const db = this.getDatabase();
    const {
      matchedSchemeId,
      previousVersionId,
      normalized,
      initialState,
      triggeredBy,
      diffSummary,
    } = input;

    return db.transaction(async (tx) => {
      const [sourceRow] = await tx
        .insert(sources)
        .values({
          title: normalized.provenance.sourceTitle,
          publisher: normalized.provenance.publisher,
          kind: normalized.provenance.sourceKind,
          sourceSystem: normalized.sourceSystem,
          url: normalized.provenance.sourceUrl,
          docRef: normalized.provenance.docRef ?? null,
          publishedAt: normalized.provenance.sourcePublishedAt
            ? new Date(normalized.provenance.sourcePublishedAt)
            : null,
          retrievedAt: new Date(normalized.provenance.retrievedAt),
          contentHash: normalized.provenance.contentHash,
        })
        .returning();

      const prevVersions = await tx
        .select()
        .from(schemeVersions)
        .where(eq(schemeVersions.schemeId, matchedSchemeId))
        .orderBy(desc(schemeVersions.createdAt));

      const nextVersionNo = incrementVersionNo(prevVersions[0]?.versionNo);

      const [newVersion] = await tx
        .insert(schemeVersions)
        .values({
          schemeId: matchedSchemeId,
          versionNo: nextVersionNo,
          verificationState: initialState,
          effectiveFrom: (
            normalized.provenance.sourcePublishedAt ??
            normalized.provenance.importedAt
          ).slice(0, 10),
          changeNote: {
            en: diffSummary,
            hi: diffSummary,
            mr: diffSummary,
          },
          content: {
            provenance: normalized.provenance,
            eligibilitySummary: normalized.eligibilitySummary,
            eligibilityCriteria: normalized.eligibilityCriteria,
            documents: normalized.documents,
            applicationSteps: normalized.applicationSteps,
            faqs: normalized.faqs,
            benefitsBreakdown: normalized.benefitsBreakdown,
            rawPayload: normalized.rawPayload,
          },
          primarySourceId: sourceRow!.id,
          createdBy: triggeredBy,
          previousVersionId: previousVersionId ?? prevVersions[0]?.id ?? null,
          isImmutable: false,
        })
        .returning();

      await tx.insert(citations).values({
        entityType: "SCHEME_VERSION",
        entityId: newVersion!.id,
        sourceId: sourceRow!.id,
        locator: normalized.provenance.sourceUrl,
      });

      await tx.insert(sourceChanges).values({
        sourceId: sourceRow!.id,
        newHash: normalized.provenance.contentHash,
        diffSummary,
        triageState: "NEW",
      });

      await tx
        .update(externalSchemeRecords)
        .set({
          latestVersionId: newVersion!.id,
          latestContentHash: normalized.provenance.contentHash,
          retrievedAt: new Date(normalized.provenance.retrievedAt),
          lastSyncedAt: new Date(),
          rawPayload: normalized.rawPayload,
          provenance: normalized.provenance as unknown as Record<string, unknown>,
        })
        .where(
          and(
            eq(externalSchemeRecords.sourceSystem, normalized.sourceSystem),
            eq(externalSchemeRecords.externalSchemeId, normalized.externalSchemeId)
          )
        );

      return {
        schemeId: matchedSchemeId,
        versionId: newVersion!.id,
        sourceId: sourceRow!.id,
      };
    });
  }

  async recordAuditItem(input: {
    syncRunId: string;
    sourceId?: string | null;
    schemeId?: string | null;
    versionId?: string | null;
    externalSchemeId: string;
    action: ImportAuditItemResult["action"];
    duplicateMatches: Record<string, unknown>[];
    diffSummary?: string;
    errorMessage?: string;
  }): Promise<void> {
    const db = this.getDatabase();
    await db.insert(importAuditItems).values({
      syncRunId: input.syncRunId,
      sourceId: input.sourceId ?? null,
      schemeId: input.schemeId ?? null,
      versionId: input.versionId ?? null,
      externalSchemeId: input.externalSchemeId,
      action: input.action,
      duplicateMatches: input.duplicateMatches,
      diffSummary: input.diffSummary ?? null,
      errorMessage: input.errorMessage ?? null,
    });
  }

  async getVersionById(
    versionId: string
  ): Promise<SchemeVersionHistoryItem | null> {
    const db = this.getDatabase();
    const [row] = await db
      .select()
      .from(schemeVersions)
      .where(eq(schemeVersions.id, versionId))
      .limit(1);
    if (!row) return null;
    return {
      versionId: row.id,
      schemeId: row.schemeId,
      versionNo: row.versionNo,
      verificationState: row.verificationState,
      createdBy: row.createdBy,
      reviewedBy: row.reviewedBy,
      verifiedAt: row.verifiedAt,
      expiresAt: row.expiresAt,
      rejectionReason: row.rejectionReason,
      fieldReviews: row.fieldReviews,
      previousVersionId: row.previousVersionId,
      isImmutable: row.isImmutable,
      createdAt: row.createdAt,
    };
  }

  async countVersionCitations(versionId: string): Promise<number> {
    const db = this.getDatabase();
    const rows = await db
      .select({ id: citations.id })
      .from(citations)
      .where(
        and(
          eq(citations.entityType, "SCHEME_VERSION"),
          eq(citations.entityId, versionId)
        )
      );
    return rows.length;
  }

  async updateVersionState(input: {
    versionId: string;
    verificationState: "UNVERIFIED" | "UNDER_REVIEW" | "VERIFIED" | "WITHDRAWN";
    reviewedBy?: string | null;
    verifiedAt?: Date | null;
    expiresAt?: Date | null;
    isImmutable?: boolean;
    rejectionReason?: string | null;
    fieldReviews?: FieldReviewEntry[];
    setSchemeCurrentVersionId?: { schemeId: string; versionId: string };
  }): Promise<SchemeVersionHistoryItem> {
    const db = this.getDatabase();
    return db.transaction(async (tx) => {
      const [updated] = await tx
        .update(schemeVersions)
        .set({
          verificationState: input.verificationState,
          ...(input.reviewedBy !== undefined
            ? { reviewedBy: input.reviewedBy }
            : {}),
          ...(input.verifiedAt !== undefined
            ? { verifiedAt: input.verifiedAt }
            : {}),
          ...(input.expiresAt !== undefined ? { expiresAt: input.expiresAt } : {}),
          ...(input.isImmutable !== undefined
            ? { isImmutable: input.isImmutable }
            : {}),
          ...(input.rejectionReason !== undefined
            ? { rejectionReason: input.rejectionReason }
            : {}),
          ...(input.fieldReviews !== undefined
            ? { fieldReviews: input.fieldReviews }
            : {}),
        })
        .where(eq(schemeVersions.id, input.versionId))
        .returning();

      if (input.setSchemeCurrentVersionId) {
        await tx
          .update(schemes)
          .set({
            currentVersionId: input.setSchemeCurrentVersionId.versionId,
            updatedAt: new Date(),
          })
          .where(eq(schemes.id, input.setSchemeCurrentVersionId.schemeId));
      }

      return {
        versionId: updated!.id,
        schemeId: updated!.schemeId,
        versionNo: updated!.versionNo,
        verificationState: updated!.verificationState,
        createdBy: updated!.createdBy,
        reviewedBy: updated!.reviewedBy,
        verifiedAt: updated!.verifiedAt,
        expiresAt: updated!.expiresAt,
        rejectionReason: updated!.rejectionReason,
        fieldReviews: updated!.fieldReviews,
        previousVersionId: updated!.previousVersionId,
        isImmutable: updated!.isImmutable,
        createdAt: updated!.createdAt,
      };
    });
  }

  async listSchemeVersionHistory(
    schemeId: string
  ): Promise<SchemeVersionHistoryItem[]> {
    const db = this.getDatabase();
    const rows = await db
      .select()
      .from(schemeVersions)
      .where(eq(schemeVersions.schemeId, schemeId))
      .orderBy(desc(schemeVersions.createdAt));

    return rows.map((row) => ({
      versionId: row.id,
      schemeId: row.schemeId,
      versionNo: row.versionNo,
      verificationState: row.verificationState,
      createdBy: row.createdBy,
      reviewedBy: row.reviewedBy,
      verifiedAt: row.verifiedAt,
      expiresAt: row.expiresAt,
      rejectionReason: row.rejectionReason,
      fieldReviews: row.fieldReviews,
      previousVersionId: row.previousVersionId,
      isImmutable: row.isImmutable,
      createdAt: row.createdAt,
    }));
  }
}

export const drizzleImportPipelineRepository =
  new DrizzleImportPipelineRepository();

export async function previewImportBatch(
  normalizedSchemes: NormalizedExternalScheme[],
  repo: ImportPipelineRepository = drizzleImportPipelineRepository
): Promise<{
  mode: "DRY_RUN";
  items: {
    scheme: NormalizedExternalScheme;
    deduplication: DuplicateDetectionReport;
  }[];
  summary: {
    total: number;
    newRecords: number;
    unchangedSkipped: number;
    updatedNewVersions: number;
    duplicatesFlagged: number;
  };
}> {
  const existing = await repo.listExistingSchemeIndex();
  const items = normalizedSchemes.map((scheme) => ({
    scheme,
    deduplication: detectSchemeDuplicates(scheme, existing),
  }));

  return {
    mode: "DRY_RUN",
    items,
    summary: {
      total: items.length,
      newRecords: items.filter((i) => i.deduplication.decision === "NEW_RECORD")
        .length,
      unchangedSkipped: items.filter(
        (i) => i.deduplication.decision === "UNCHANGED_SKIP"
      ).length,
      updatedNewVersions: items.filter(
        (i) => i.deduplication.decision === "UPDATED_NEW_VERSION"
      ).length,
      duplicatesFlagged: items.filter(
        (i) => i.deduplication.decision === "DUPLICATE_FLAGGED"
      ).length,
    },
  };
}

export async function executeImportBatch(
  normalizedSchemes: NormalizedExternalScheme[],
  options: {
    sourceSystem: ExternalSourceSystem;
    triggeredBy: string;
    initialState?: string;
  },
  repo: ImportPipelineRepository = drizzleImportPipelineRepository
): Promise<{
  syncRun: SyncRunRecord;
  items: ImportAuditItemResult[];
}> {
  const requestedState = options.initialState ?? "UNVERIFIED";
  if (requestedState !== "UNVERIFIED" && requestedState !== "UNDER_REVIEW") {
    throw new AutoVerificationForbiddenError();
  }

  const syncRun = await repo.createSyncRun({
    sourceSystem: options.sourceSystem,
    mode: "IMPORT",
    triggeredBy: options.triggeredBy,
    fetchedCount: normalizedSchemes.length,
  });

  let createdCount = 0;
  let updatedCount = 0;
  let skippedCount = 0;
  let duplicateCount = 0;
  let errorCount = 0;
  const results: ImportAuditItemResult[] = [];

  for (const normalized of normalizedSchemes) {
    const existingIndex = await repo.listExistingSchemeIndex();
    const dedup = detectSchemeDuplicates(normalized, existingIndex);

    try {
      if (dedup.decision === "UNCHANGED_SKIP") {
        skippedCount += 1;
        await repo.recordAuditItem({
          syncRunId: syncRun.id,
          schemeId: dedup.primaryMatch?.schemeId ?? null,
          externalSchemeId: normalized.externalSchemeId,
          action: "UNCHANGED_SKIPPED",
          duplicateMatches: dedup.candidates as unknown as Record<string, unknown>[],
          diffSummary: dedup.reason,
        });
        results.push({
          externalSchemeId: normalized.externalSchemeId,
          schemeId: dedup.primaryMatch?.schemeId ?? null,
          versionId: null,
          sourceId: null,
          action: "UNCHANGED_SKIPPED",
          verificationState: null,
          deduplication: dedup,
          diffSummary: dedup.reason,
        });
        continue;
      }

      if (dedup.decision === "DUPLICATE_FLAGGED") {
        duplicateCount += 1;
        await repo.recordAuditItem({
          syncRunId: syncRun.id,
          schemeId: dedup.primaryMatch?.schemeId ?? null,
          externalSchemeId: normalized.externalSchemeId,
          action: "DUPLICATE_FLAGGED",
          duplicateMatches: dedup.candidates as unknown as Record<string, unknown>[],
          diffSummary: dedup.reason,
        });
        results.push({
          externalSchemeId: normalized.externalSchemeId,
          schemeId: dedup.primaryMatch?.schemeId ?? null,
          versionId: null,
          sourceId: null,
          action: "DUPLICATE_FLAGGED",
          verificationState: null,
          deduplication: dedup,
          diffSummary: dedup.reason,
        });
        continue;
      }

      if (dedup.decision === "UPDATED_NEW_VERSION" && dedup.primaryMatch) {
        const matchedEntry = existingIndex.find(
          (e) => e.schemeId === dedup.primaryMatch!.schemeId
        );
        const createdVer = await repo.createNewVersionForMatchedScheme({
          matchedSchemeId: dedup.primaryMatch.schemeId,
          previousVersionId: matchedEntry?.latestVersionId ?? null,
          normalized,
          initialState: requestedState,
          triggeredBy: options.triggeredBy,
          diffSummary: dedup.reason,
        });
        updatedCount += 1;
        await repo.recordAuditItem({
          syncRunId: syncRun.id,
          sourceId: createdVer.sourceId,
          schemeId: createdVer.schemeId,
          versionId: createdVer.versionId,
          externalSchemeId: normalized.externalSchemeId,
          action: "NEW_VERSION_UNVERIFIED",
          duplicateMatches: dedup.candidates as unknown as Record<string, unknown>[],
          diffSummary: dedup.reason,
        });
        results.push({
          externalSchemeId: normalized.externalSchemeId,
          schemeId: createdVer.schemeId,
          versionId: createdVer.versionId,
          sourceId: createdVer.sourceId,
          action: "NEW_VERSION_UNVERIFIED",
          verificationState: requestedState,
          deduplication: dedup,
          diffSummary: dedup.reason,
        });
        continue;
      }

      const created = await repo.createImportedSchemeRecord({
        normalized,
        initialState: requestedState,
        triggeredBy: options.triggeredBy,
      });
      createdCount += 1;
      await repo.recordAuditItem({
        syncRunId: syncRun.id,
        sourceId: created.sourceId,
        schemeId: created.schemeId,
        versionId: created.versionId,
        externalSchemeId: normalized.externalSchemeId,
        action: "CREATED_UNVERIFIED",
        duplicateMatches: [],
        diffSummary: "New scheme imported in unverified state.",
      });
      results.push({
        externalSchemeId: normalized.externalSchemeId,
        schemeId: created.schemeId,
        versionId: created.versionId,
        sourceId: created.sourceId,
        action: "CREATED_UNVERIFIED",
        verificationState: requestedState,
        deduplication: dedup,
        diffSummary: "New scheme imported in unverified state.",
      });
    } catch (err) {
      errorCount += 1;
      const msg = err instanceof Error ? err.message : "Import item failed";
      await repo.recordAuditItem({
        syncRunId: syncRun.id,
        externalSchemeId: normalized.externalSchemeId,
        action: "FAILED",
        duplicateMatches: [],
        errorMessage: msg,
      });
      results.push({
        externalSchemeId: normalized.externalSchemeId,
        schemeId: null,
        versionId: null,
        sourceId: null,
        action: "FAILED",
        verificationState: null,
        deduplication: dedup,
        errorMessage: msg,
      });
    }
  }

  const finalStatus: SyncRunRecord["status"] =
    errorCount === 0
      ? "COMPLETED"
      : errorCount < normalizedSchemes.length
        ? "PARTIAL"
        : "FAILED";

  const finishedRun = await repo.finishSyncRun(syncRun.id, {
    status: finalStatus,
    createdCount,
    updatedCount,
    skippedCount,
    duplicateCount,
    errorCount,
    summary: {
      initialState: requestedState,
      total: normalizedSchemes.length,
    },
  });

  return {
    syncRun: finishedRun,
    items: results,
  };
}

const REVIEWER_ROLES = new Set(["REVIEWER", "NATIONAL_LEAD"]);

export async function reviewImportedVersion(
  input: {
    versionId: string;
    reviewerId: string;
    reviewerRole: string;
    decision: "APPROVE" | "RETURN" | "REJECT";
    fieldReviews?: FieldReviewEntry[];
    rejectionReason?: string;
    expiresInDays?: number;
  },
  repo: ImportPipelineRepository = drizzleImportPipelineRepository
): Promise<SchemeVersionHistoryItem> {
  if (!REVIEWER_ROLES.has(input.reviewerRole)) {
    throw new UnauthorizedReviewerRoleError(input.reviewerRole);
  }

  const version = await repo.getVersionById(input.versionId);
  if (!version) {
    throw new Error(`Scheme version ${input.versionId} not found.`);
  }

  if (version.isImmutable) {
    throw new ImmutableVersionError(
      `Scheme version ${version.versionNo} is already published and immutable. Create a new version instead of modifying it.`
    );
  }

  if (input.decision === "APPROVE") {
    if (input.reviewerId === version.createdBy) {
      throw new TwoPersonRuleError(
        `FOUR_EYES_REQUIRED: Importer/creator "${version.createdBy}" cannot approve their own imported scheme version.`
      );
    }

    const citationCount = await repo.countVersionCitations(version.versionId);
    if (citationCount === 0) {
      throw new MissingCitationError(
        "At least one official source citation is required before marking VERIFIED."
      );
    }

    const now = new Date();
    const expiresAt = new Date(
      now.getTime() + (input.expiresInDays ?? 90) * 86_400_000
    );

    return repo.updateVersionState({
      versionId: version.versionId,
      verificationState: "VERIFIED",
      reviewedBy: input.reviewerId,
      verifiedAt: now,
      expiresAt,
      isImmutable: true,
      rejectionReason: null,
      fieldReviews: input.fieldReviews,
      setSchemeCurrentVersionId: {
        schemeId: version.schemeId,
        versionId: version.versionId,
      },
    });
  }

  if (input.decision === "REJECT") {
    if (!input.rejectionReason || !input.rejectionReason.trim()) {
      throw new RejectionReasonRequiredError();
    }
    return repo.updateVersionState({
      versionId: version.versionId,
      verificationState: "WITHDRAWN",
      reviewedBy:
        input.reviewerId !== version.createdBy ? input.reviewerId : null,
      rejectionReason: input.rejectionReason.trim(),
      fieldReviews: input.fieldReviews,
    });
  }

  return repo.updateVersionState({
    versionId: version.versionId,
    verificationState: "UNVERIFIED",
    reviewedBy:
      input.reviewerId !== version.createdBy ? input.reviewerId : null,
    rejectionReason: input.rejectionReason?.trim() ?? null,
    fieldReviews: input.fieldReviews,
  });
}
