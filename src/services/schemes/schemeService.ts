import { and, desc, eq, gt, isNotNull } from "drizzle-orm";
import { getDb } from "@/db";
import {
  citations,
  schemes,
  schemeSectors,
  schemeTranslations,
  schemeVersions,
} from "@/db/schema";
import type { LocalizedJson } from "@/db/schema/reference";

export class TwoPersonRuleError extends Error {
  readonly code = "FOUR_EYES_REQUIRED";
  constructor(message: string) {
    super(message);
    this.name = "TwoPersonRuleError";
  }
}

export class ImmutableVersionError extends Error {
  readonly code = "IMMUTABLE_VERSION";
  constructor(message: string) {
    super(message);
    this.name = "ImmutableVersionError";
  }
}

export class MissingCitationError extends Error {
  readonly code = "CITATION_REQUIRED";
  constructor(message: string) {
    super(message);
    this.name = "MissingCitationError";
  }
}

export interface CreateSchemeDraftInput {
  slug: string;
  officialCode?: string;
  level: "CENTRAL" | "STATE" | "DISTRICT" | "REGION";
  stateCode?: string;
  departmentId: string;
  sectorIds?: string[];
  benefitType:
    | "DIRECT_CASH"
    | "SUBSIDY"
    | "INSURANCE"
    | "CREDIT_SUBVENTION"
    | "INPUT_SUPPORT"
    | "PENSION";
  targetFarmerTypes?: string[];
  maxBenefitInr?: number;
  deadline?: string;
  officialLinkId?: string;
  primarySourceId: string;
  createdBy: string;
  effectiveFrom: string;
  changeNote: LocalizedJson;
  translationEn: {
    title: string;
    shortBenefit: string;
    summary30Sec: string;
    whoIsItFor: string;
  };
  content?: Record<string, unknown>;
}

export async function createSchemeDraft(input: CreateSchemeDraftInput) {
  const db = getDb();

  return db.transaction(async (tx) => {
    const [scheme] = await tx
      .insert(schemes)
      .values({
        slug: input.slug,
        officialCode: input.officialCode ?? null,
        level: input.level,
        stateCode: input.stateCode ?? null,
        departmentId: input.departmentId,
        status: "UPCOMING",
        benefitType: input.benefitType,
        targetFarmerTypes: input.targetFarmerTypes ?? [],
        maxBenefitInr: input.maxBenefitInr ?? 0,
        deadline: input.deadline ?? null,
        officialLinkId: input.officialLinkId ?? null,
      })
      .returning();

    if (input.sectorIds?.length) {
      await tx.insert(schemeSectors).values(
        input.sectorIds.map((sectorId) => ({
          schemeId: scheme!.id,
          sectorId,
        }))
      );
    }

    const [version] = await tx
      .insert(schemeVersions)
      .values({
        schemeId: scheme!.id,
        versionNo: "v1.0",
        verificationState: "UNVERIFIED",
        effectiveFrom: input.effectiveFrom,
        changeNote: input.changeNote,
        content: input.content ?? {},
        primarySourceId: input.primarySourceId,
        createdBy: input.createdBy,
        isImmutable: false,
      })
      .returning();

    await tx.insert(schemeTranslations).values({
      versionId: version!.id,
      lang: "en",
      title: input.translationEn.title,
      shortBenefit: input.translationEn.shortBenefit,
      summary30Sec: input.translationEn.summary30Sec,
      whoIsItFor: input.translationEn.whoIsItFor,
      reviewState: "DRAFT",
    });

    await tx.insert(citations).values({
      entityType: "SCHEME_VERSION",
      entityId: version!.id,
      sourceId: input.primarySourceId,
      locator: "Primary official source",
    });

    return { scheme: scheme!, version: version! };
  });
}

export async function updateDraftVersionContent(input: {
  versionId: string;
  content: Record<string, unknown>;
  changeNote?: LocalizedJson;
}) {
  const db = getDb();
  const [existing] = await db
    .select()
    .from(schemeVersions)
    .where(eq(schemeVersions.id, input.versionId))
    .limit(1);

  if (!existing) {
    throw new Error(`Scheme version ${input.versionId} not found`);
  }

  if (existing.isImmutable || existing.verificationState === "VERIFIED") {
    throw new ImmutableVersionError(
      `Published version ${existing.versionNo} is immutable. Create a new scheme version instead of modifying published data.`
    );
  }

  const [updated] = await db
    .update(schemeVersions)
    .set({
      content: input.content,
      changeNote: input.changeNote ?? existing.changeNote,
    })
    .where(eq(schemeVersions.id, input.versionId))
    .returning();

  return updated!;
}

export async function createNewSchemeVersion(input: {
  schemeId: string;
  versionNo: string;
  previousVersionId: string;
  effectiveFrom: string;
  changeNote: LocalizedJson;
  primarySourceId: string;
  createdBy: string;
  content: Record<string, unknown>;
}) {
  const db = getDb();

  return db.transaction(async (tx) => {
    const [newVersion] = await tx
      .insert(schemeVersions)
      .values({
        schemeId: input.schemeId,
        versionNo: input.versionNo,
        verificationState: "UNVERIFIED",
        effectiveFrom: input.effectiveFrom,
        changeNote: input.changeNote,
        content: input.content,
        primarySourceId: input.primarySourceId,
        createdBy: input.createdBy,
        previousVersionId: input.previousVersionId,
        isImmutable: false,
      })
      .returning();

    await tx.insert(citations).values({
      entityType: "SCHEME_VERSION",
      entityId: newVersion!.id,
      sourceId: input.primarySourceId,
      locator: "Version update citation",
    });

    return newVersion!;
  });
}

export async function submitVersionForReview(versionId: string) {
  const db = getDb();
  const [existing] = await db
    .select()
    .from(schemeVersions)
    .where(eq(schemeVersions.id, versionId))
    .limit(1);

  if (!existing) throw new Error(`Version ${versionId} not found`);
  if (existing.isImmutable) {
    throw new ImmutableVersionError("Published version cannot be re-submitted");
  }

  const [updated] = await db
    .update(schemeVersions)
    .set({ verificationState: "UNDER_REVIEW" })
    .where(eq(schemeVersions.id, versionId))
    .returning();

  return updated!;
}

export async function reviewSchemeVersion(input: {
  versionId: string;
  reviewerId: string;
  decision: "APPROVE" | "RETURN" | "REJECT";
  expiresInDays?: number;
}) {
  const db = getDb();

  return db.transaction(async (tx) => {
    const [version] = await tx
      .select()
      .from(schemeVersions)
      .where(eq(schemeVersions.id, input.versionId))
      .limit(1);

    if (!version) {
      throw new Error(`Scheme version ${input.versionId} not found`);
    }

    if (version.isImmutable) {
      throw new ImmutableVersionError(
        `Version ${version.versionNo} is already published and immutable.`
      );
    }

    // Two-Person Rule (author != verifier)
    if (input.decision === "APPROVE" && input.reviewerId === version.createdBy) {
      throw new TwoPersonRuleError(
        `FOUR_EYES_REQUIRED: Creator "${version.createdBy}" cannot approve their own scheme version.`
      );
    }

    if (input.decision === "APPROVE") {
      const versionCitations = await tx
        .select()
        .from(citations)
        .where(
          and(
            eq(citations.entityType, "SCHEME_VERSION"),
            eq(citations.entityId, version.id)
          )
        );

      if (versionCitations.length === 0) {
        throw new MissingCitationError(
          "At least one official source citation is required before marking VERIFIED."
        );
      }

      const now = new Date();
      const expiresAt = new Date(
        now.getTime() + (input.expiresInDays ?? 90) * 86_400_000
      );

      const [approved] = await tx
        .update(schemeVersions)
        .set({
          verificationState: "VERIFIED",
          reviewedBy: input.reviewerId,
          verifiedAt: now,
          expiresAt,
          isImmutable: true,
        })
        .where(eq(schemeVersions.id, version.id))
        .returning();

      await tx
        .update(schemes)
        .set({
          currentVersionId: approved!.id,
          updatedAt: now,
        })
        .where(eq(schemes.id, version.schemeId));

      return approved!;
    }

    const nextState = input.decision === "REJECT" ? "WITHDRAWN" : "UNVERIFIED";
    const [returned] = await tx
      .update(schemeVersions)
      .set({
        verificationState: nextState,
        reviewedBy:
          input.reviewerId !== version.createdBy ? input.reviewerId : null,
      })
      .where(eq(schemeVersions.id, version.id))
      .returning();

    return returned!;
  });
}

export async function transitionPublishedVersionStatus(
  versionId: string,
  nextState: "STALE" | "WITHDRAWN"
) {
  const db = getDb();
  const [updated] = await db
    .update(schemeVersions)
    .set({ verificationState: nextState })
    .where(eq(schemeVersions.id, versionId))
    .returning();

  return updated!;
}

/**
 * Public read query: returns only VERIFIED and non-expired scheme versions.
 * Unverified, Under-Review, Stale, Withdrawn, or expired versions are excluded.
 */
export async function listPublicVerifiedSchemes(now: Date = new Date()) {
  const db = getDb();
  return db
    .select()
    .from(schemes)
    .innerJoin(schemeVersions, eq(schemes.currentVersionId, schemeVersions.id))
    .where(
      and(
        eq(schemeVersions.verificationState, "VERIFIED"),
        isNotNull(schemeVersions.expiresAt),
        gt(schemeVersions.expiresAt, now)
      )
    )
    .orderBy(desc(schemes.updatedAt));
}
