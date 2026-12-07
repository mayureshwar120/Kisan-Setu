import { and, asc, desc, eq, gt, inArray, isNotNull } from "drizzle-orm";
import type { NodePgDatabase } from "drizzle-orm/node-postgres";
import { getDb, getPool, schema } from "@/db";
import { formatSafeDbErrorLog } from "@/db/errorLog";
import {
  applicationSteps,
  benefitFormulas,
  citations,
  coverageSnapshots,
  departments,
  districts,
  documentRequirements,
  documentTypes,
  eligibilityRules,
  faqs,
  officialLinks,
  schemeGeographies,
  schemes,
  schemeSectors,
  schemeTranslations,
  schemeVersions,
  sectors,
  sources,
  states,
} from "@/db/schema";
import type {
  ApplicationStep,
  BenefitFormula,
  CoverageStatus,
  EligibilityRule,
  FarmerType,
  LocalizedString,
  RuleField,
  RuleOperator,
  Scheme,
  SchemeDocumentRequirement,
  SchemeFaq,
  SchemeLevel,
  SchemeVersionRecord,
  SectorSlug,
  SourceCitation,
  StateCoverageSummary,
  StateUTInfo,
} from "@/types/domain";
import { buildSchemeTrustEnvelope } from "@/services/trust/trustEnvelope";

export interface PublicSchemeQueryResult {
  schemes: Scheme[];
  unverifiedHiddenCount: number;
}

export interface CoverageSnapshotQueryResult {
  national: {
    centralVerified: number;
    centralStale: number;
    centralUnderReview: number;
    centralUnverified: number;
    centralExpired: number;
  };
  states: StateCoverageSummary[];
}

export interface DatabaseHealthResult {
  configured: boolean;
  connected: boolean;
  status: "CONNECTED" | "NOT_CONFIGURED" | "UNAVAILABLE";
  latencyMs?: number;
  message?: string;
}

export interface PublicDataRepository {
  listVerifiedSchemes(now: Date): Promise<PublicSchemeQueryResult>;
  getVerifiedSchemeBySlug(slug: string, now: Date): Promise<Scheme | null>;
  listStatesWithCoverage(now: Date): Promise<StateUTInfo[]>;
  getCoverageOverview(
    options: { snapshotDate?: string },
    now: Date
  ): Promise<CoverageSnapshotQueryResult>;
  checkHealth(): Promise<DatabaseHealthResult>;
}

function buildLocalizedString(
  enVal: string,
  hiVal?: string | null,
  mrVal?: string | null,
  hiReviewed?: boolean,
  mrReviewed?: boolean
): LocalizedString {
  return {
    en: enVal,
    hi: hiVal && hiVal.trim().length > 0 ? hiVal : enVal,
    mr: mrVal && mrVal.trim().length > 0 ? mrVal : enVal,
    ...(hiReviewed !== undefined ? { hiReviewed } : {}),
    ...(mrReviewed !== undefined ? { mrReviewed } : {}),
  };
}

function mapBenefitFormulaType(
  formulaType: string
): BenefitFormula["type"] {
  if (
    formulaType === "FIXED_ANNUAL" ||
    formulaType === "PERCENT_SUBSIDY" ||
    formulaType === "PER_ACRE_PREMIUM"
  ) {
    return formulaType;
  }
  return "FIXED_ANNUAL";
}

function mapSchemeLevel(level: string): SchemeLevel {
  if (level === "CENTRAL" || level === "STATE" || level === "DISTRICT") {
    return level;
  }
  return "STATE";
}

async function hydrateVerifiedSchemes(
  db: NodePgDatabase<typeof schema>,
  baseRows: {
    scheme: typeof schemes.$inferSelect;
    version: typeof schemeVersions.$inferSelect;
    department: typeof departments.$inferSelect;
    officialLink: typeof officialLinks.$inferSelect | null;
  }[],
  now: Date
): Promise<Scheme[]> {
  if (baseRows.length === 0) return [];

  const schemeIds = baseRows.map((r) => r.scheme.id);
  const versionIds = baseRows.map((r) => r.version.id);

  const [
    translationRows,
    sectorJoinRows,
    geoRows,
    ruleRows,
    formulaRows,
    docReqRows,
    stepRows,
    faqRows,
    citationRows,
    allVersionRows,
  ] = await Promise.all([
    db
      .select()
      .from(schemeTranslations)
      .where(inArray(schemeTranslations.versionId, versionIds)),
    db
      .select({
        schemeId: schemeSectors.schemeId,
        sectorSlug: sectors.slug,
      })
      .from(schemeSectors)
      .innerJoin(sectors, eq(schemeSectors.sectorId, sectors.id))
      .where(inArray(schemeSectors.schemeId, schemeIds)),
    db
      .select({
        schemeId: schemeGeographies.schemeId,
        districtCode: districts.code,
      })
      .from(schemeGeographies)
      .leftJoin(districts, eq(schemeGeographies.districtId, districts.id))
      .where(inArray(schemeGeographies.schemeId, schemeIds)),
    db
      .select()
      .from(eligibilityRules)
      .where(inArray(eligibilityRules.versionId, versionIds))
      .orderBy(asc(eligibilityRules.sortOrder)),
    db
      .select()
      .from(benefitFormulas)
      .where(inArray(benefitFormulas.versionId, versionIds)),
    db
      .select({
        req: documentRequirements,
        docSlug: documentTypes.slug,
      })
      .from(documentRequirements)
      .innerJoin(
        documentTypes,
        eq(documentRequirements.documentTypeId, documentTypes.id)
      )
      .where(inArray(documentRequirements.versionId, versionIds)),
    db
      .select({
        step: applicationSteps,
        linkUrl: officialLinks.url,
      })
      .from(applicationSteps)
      .leftJoin(
        officialLinks,
        eq(applicationSteps.officialLinkId, officialLinks.id)
      )
      .where(inArray(applicationSteps.versionId, versionIds))
      .orderBy(asc(applicationSteps.position)),
    db
      .select()
      .from(faqs)
      .where(inArray(faqs.versionId, versionIds))
      .orderBy(asc(faqs.sortOrder)),
    db
      .select({
        citation: citations,
        source: sources,
      })
      .from(citations)
      .innerJoin(sources, eq(citations.sourceId, sources.id))
      .where(
        and(
          eq(citations.entityType, "SCHEME_VERSION"),
          inArray(citations.entityId, versionIds)
        )
      ),
    db
      .select()
      .from(schemeVersions)
      .where(
        and(
          inArray(schemeVersions.schemeId, schemeIds),
          eq(schemeVersions.verificationState, "VERIFIED")
        )
      )
      .orderBy(desc(schemeVersions.createdAt)),
  ]);

  // Also ensure primarySourceId is included even if citations are missing
  const primarySourceIds = Array.from(
    new Set(baseRows.map((r) => r.version.primarySourceId))
  );
  const primarySourceRows =
    primarySourceIds.length > 0
      ? await db
          .select()
          .from(sources)
          .where(inArray(sources.id, primarySourceIds))
      : [];
  const primarySourceById = new Map(primarySourceRows.map((s) => [s.id, s]));

  return baseRows.map(({ scheme, version, department, officialLink }) => {
    const translations = translationRows.filter(
      (t) => t.versionId === version.id
    );
    const enTr = translations.find((t) => t.lang === "en");
    const hiTr = translations.find((t) => t.lang === "hi");
    const mrTr = translations.find((t) => t.lang === "mr");

    const fallbackTitle = scheme.officialCode ?? scheme.slug;
    const name = buildLocalizedString(
      enTr?.title ?? fallbackTitle,
      hiTr?.title,
      mrTr?.title,
      hiTr ? hiTr.reviewState === "APPROVED" : false,
      mrTr ? mrTr.reviewState === "APPROVED" : false
    );
    const shortBenefit = buildLocalizedString(
      enTr?.shortBenefit ?? "",
      hiTr?.shortBenefit,
      mrTr?.shortBenefit
    );
    const summary30Sec = buildLocalizedString(
      enTr?.summary30Sec ?? "",
      hiTr?.summary30Sec,
      mrTr?.summary30Sec
    );
    const whoIsItFor = buildLocalizedString(
      enTr?.whoIsItFor ?? "",
      hiTr?.whoIsItFor,
      mrTr?.whoIsItFor
    );

    const sectorsList = sectorJoinRows
      .filter((s) => s.schemeId === scheme.id)
      .map((s) => s.sectorSlug as SectorSlug);

    const districtCodes = geoRows
      .filter((g) => g.schemeId === scheme.id && g.districtCode)
      .map((g) => g.districtCode as string);

    const versionCitations = citationRows.filter(
      (c) => c.citation.entityId === version.id
    );
    const mappedSources: SourceCitation[] = versionCitations.map(
      ({ citation, source }) => ({
        id: source.id,
        title: source.title,
        publisher: source.publisher,
        kind: source.kind,
        url: source.url,
        docRef: source.docRef ?? undefined,
        retrievedAt: source.retrievedAt.toISOString(),
        locator: citation.locator ?? undefined,
      })
    );

    if (mappedSources.length === 0) {
      const fallbackSrc = primarySourceById.get(version.primarySourceId);
      if (fallbackSrc) {
        mappedSources.push({
          id: fallbackSrc.id,
          title: fallbackSrc.title,
          publisher: fallbackSrc.publisher,
          kind: fallbackSrc.kind,
          url: fallbackSrc.url,
          docRef: fallbackSrc.docRef ?? undefined,
          retrievedAt: fallbackSrc.retrievedAt.toISOString(),
        });
      }
    }

    const mappedRules: EligibilityRule[] = ruleRows
      .filter((r) => r.versionId === version.id)
      .map((r) => ({
        id: r.id,
        field: r.field as RuleField,
        operator: r.operator as RuleOperator,
        value: r.value,
        severity: r.severity,
        label: r.label,
        fixHint: r.fixHint ?? undefined,
        citationId: mappedSources[0]?.id ?? version.primarySourceId,
      }));

    const formulaRow = formulaRows.find((f) => f.versionId === version.id);
    const benefitFormula: BenefitFormula | undefined = formulaRow
      ? {
          id: formulaRow.id,
          type: mapBenefitFormulaType(formulaRow.formulaType),
          description: formulaRow.description,
          formulaText: formulaRow.formulaText,
          ratePercent:
            formulaRow.ratePercent !== null
              ? Number(formulaRow.ratePercent)
              : undefined,
          maxCeilingInr: formulaRow.maxCeilingInr ?? undefined,
          fixedAmountInr: formulaRow.fixedAmountInr ?? undefined,
          unitCostDefaultInr: formulaRow.unitCostDefaultInr ?? undefined,
          installments: formulaRow.installments ?? undefined,
          cashflowNote: formulaRow.cashflowNote,
          rateDate: formulaRow.rateDate,
          sourceRef: formulaRow.sourceRef,
        }
      : undefined;

    const docs: SchemeDocumentRequirement[] = docReqRows
      .filter((d) => d.req.versionId === version.id)
      .map((d) => ({
        documentId: d.docSlug,
        requirement: d.req.requirement,
        whyRequired: d.req.whyRequired,
        conditionNote: d.req.note ?? undefined,
      }));

    const steps: ApplicationStep[] = stepRows
      .filter((s) => s.step.versionId === version.id)
      .map((s) => ({
        position: s.step.position,
        track: s.step.track,
        title: s.step.title,
        description: s.step.description,
        portalUrl: s.linkUrl ?? undefined,
        officeHint: s.step.officeHint ?? undefined,
      }));

    const mappedFaqs: SchemeFaq[] = faqRows
      .filter((f) => f.versionId === version.id)
      .map((f) => ({
        id: f.id,
        question: f.question,
        answer: f.answer,
        sourceId: mappedSources[0]?.id ?? version.primarySourceId,
      }));

    const versionHistory: SchemeVersionRecord[] = allVersionRows
      .filter((v) => v.schemeId === scheme.id)
      .map((v) => ({
        versionNo: v.versionNo,
        effectiveFrom: v.effectiveFrom,
        changeNote: v.changeNote,
        createdBy: v.createdBy,
        reviewedBy: v.reviewedBy ?? "",
        approvedAt: (v.verifiedAt ?? v.createdAt).toISOString(),
      }));

    const versionContent = (version.content ?? {}) as Record<string, unknown>;
    const benefitsBreakdown = Array.isArray(versionContent.benefitsBreakdown)
      ? (versionContent.benefitsBreakdown as LocalizedString[])
      : [];

    const trust = buildSchemeTrustEnvelope({
      trustClass: "VERIFIED",
      verificationState: version.verificationState,
      verifiedAt: version.verifiedAt,
      expiresAt: version.expiresAt,
      sources: mappedSources,
      schemeVersion: version.versionNo,
      fetchedAt: now,
    });

    const officialPortalUrl =
      officialLink?.url ?? `https://${department.officialDomain}`;

    return {
      id: scheme.id,
      slug: scheme.slug,
      officialCode: scheme.officialCode ?? undefined,
      name,
      shortBenefit,
      summary30Sec,
      whoIsItFor,
      level: mapSchemeLevel(scheme.level),
      stateCode: scheme.stateCode ?? undefined,
      districtCodes: districtCodes.length > 0 ? districtCodes : undefined,
      department: buildLocalizedString(
        department.nameEn,
        department.nameHi,
        department.nameMr
      ),
      sectors: sectorsList,
      benefitType: scheme.benefitType,
      targetFarmerTypes: scheme.targetFarmerTypes as FarmerType[],
      status: scheme.status,
      deadline: scheme.deadline ?? undefined,
      maxBenefitInr: scheme.maxBenefitInr,
      officialPortalUrl,
      officialDomain: officialLink?.domain ?? department.officialDomain,
      trust,
      createdBy: version.createdBy,
      reviewedBy: version.reviewedBy ?? undefined,
      rules: mappedRules,
      benefitFormula,
      benefitsBreakdown,
      documents: docs,
      applicationSteps: steps,
      faqs: mappedFaqs,
      versions: versionHistory,
      tags: scheme.tags,
    };
  });
}

export class DrizzlePublicDataRepository implements PublicDataRepository {
  private readonly getDatabase: () => NodePgDatabase<typeof schema>;

  constructor(getDatabase: () => NodePgDatabase<typeof schema> = getDb) {
    this.getDatabase = getDatabase;
  }

  async listVerifiedSchemes(now: Date): Promise<PublicSchemeQueryResult> {
    const db = this.getDatabase();

    const baseRows = await db
      .select({
        scheme: schemes,
        version: schemeVersions,
        department: departments,
        officialLink: officialLinks,
      })
      .from(schemes)
      .innerJoin(
        schemeVersions,
        eq(schemes.currentVersionId, schemeVersions.id)
      )
      .innerJoin(departments, eq(schemes.departmentId, departments.id))
      .leftJoin(officialLinks, eq(schemes.officialLinkId, officialLinks.id))
      .where(
        and(
          eq(schemeVersions.verificationState, "VERIFIED"),
          isNotNull(schemeVersions.expiresAt),
          gt(schemeVersions.expiresAt, now)
        )
      )
      .orderBy(desc(schemes.updatedAt));

    const allSchemeRows = await db
      .select({
        id: schemes.id,
        verificationState: schemeVersions.verificationState,
        expiresAt: schemeVersions.expiresAt,
      })
      .from(schemes)
      .leftJoin(
        schemeVersions,
        eq(schemes.currentVersionId, schemeVersions.id)
      );

    const visibleIds = new Set(baseRows.map((r) => r.scheme.id));
    const unverifiedHiddenCount = allSchemeRows.filter(
      (r) => !visibleIds.has(r.id)
    ).length;

    const hydrated = await hydrateVerifiedSchemes(db, baseRows, now);
    return {
      schemes: hydrated,
      unverifiedHiddenCount,
    };
  }

  async getVerifiedSchemeBySlug(
    slug: string,
    now: Date
  ): Promise<Scheme | null> {
    const db = this.getDatabase();

    const baseRows = await db
      .select({
        scheme: schemes,
        version: schemeVersions,
        department: departments,
        officialLink: officialLinks,
      })
      .from(schemes)
      .innerJoin(
        schemeVersions,
        eq(schemes.currentVersionId, schemeVersions.id)
      )
      .innerJoin(departments, eq(schemes.departmentId, departments.id))
      .leftJoin(officialLinks, eq(schemes.officialLinkId, officialLinks.id))
      .where(
        and(
          eq(schemes.slug, slug),
          eq(schemeVersions.verificationState, "VERIFIED"),
          isNotNull(schemeVersions.expiresAt),
          gt(schemeVersions.expiresAt, now)
        )
      )
      .limit(1);

    if (baseRows.length === 0) return null;
    const hydrated = await hydrateVerifiedSchemes(db, baseRows, now);
    return hydrated[0] ?? null;
  }

  async listStatesWithCoverage(now: Date): Promise<StateUTInfo[]> {
    const db = this.getDatabase();

    const [stateRows, districtRows, deptRows, snapshotRows, schemeCountRows] =
      await Promise.all([
        db
          .select()
          .from(states)
          .orderBy(asc(states.wave), asc(states.nameEn)),
        db.select().from(districts).orderBy(asc(districts.nameEn)),
        db
          .select()
          .from(departments)
          .where(eq(departments.level, "STATE")),
        db
          .select()
          .from(coverageSnapshots)
          .orderBy(desc(coverageSnapshots.snapshotDate)),
        db
          .select({
            stateCode: schemes.stateCode,
            level: schemes.level,
            verificationState: schemeVersions.verificationState,
            expiresAt: schemeVersions.expiresAt,
          })
          .from(schemes)
          .leftJoin(
            schemeVersions,
            eq(schemes.currentVersionId, schemeVersions.id)
          ),
      ]);

    const latestSnapshotByState = new Map<
      string,
      typeof coverageSnapshots.$inferSelect
    >();
    for (const snap of snapshotRows) {
      if (!latestSnapshotByState.has(snap.stateCode)) {
        latestSnapshotByState.set(snap.stateCode, snap);
      }
    }

    return stateRows.map((st) => {
      const snap = latestSnapshotByState.get(st.code);
      const stateSchemes = schemeCountRows.filter(
        (r) => r.stateCode === st.code
      );
      const verifiedLive = stateSchemes.filter(
        (r) =>
          r.verificationState === "VERIFIED" &&
          r.expiresAt !== null &&
          r.expiresAt.getTime() > now.getTime()
      ).length;
      const underReviewLive = stateSchemes.filter(
        (r) => r.verificationState === "UNDER_REVIEW"
      ).length;
      const staleLive = stateSchemes.filter(
        (r) =>
          r.verificationState === "STALE" ||
          (r.verificationState === "VERIFIED" &&
            (r.expiresAt === null || r.expiresAt.getTime() <= now.getTime()))
      ).length;

      const stateDept = deptRows.find((d) => d.stateCode === st.code);
      const stDistricts = districtRows
        .filter((d) => d.stateCode === st.code)
        .map((d) => ({
          code: d.code,
          name: buildLocalizedString(d.nameEn, d.nameHi, d.nameMr),
        }));

      return {
        code: st.code,
        name: buildLocalizedString(st.nameEn, st.nameHi, st.nameMr),
        type: st.type,
        wave: (st.wave <= 3 && st.wave >= 0 ? st.wave : 3) as 0 | 1 | 2 | 3,
        coverageStatus: (snap?.coverageStatus ??
          st.coverageStatus) as CoverageStatus,
        inventoryCount: Math.max(snap?.inventoryCount ?? 0, stateSchemes.length),
        verifiedCount:
          stateSchemes.length > 0 ? verifiedLive : (snap?.verifiedCount ?? 0),
        underReviewCount:
          stateSchemes.length > 0
            ? underReviewLive
            : (snap?.underReviewCount ?? 0),
        staleCount:
          stateSchemes.length > 0 ? staleLive : (snap?.staleCount ?? 0),
        lastFullReviewDate: st.lastFullReviewAt
          ? st.lastFullReviewAt.toISOString().slice(0, 10)
          : null,
        officialPortalUrl: st.officialPortalUrl,
        helplineNumber: st.helplineNumber,
        helplineVerifiedAt: st.helplineVerifiedAt
          ? st.helplineVerifiedAt.toISOString().slice(0, 10)
          : "",
        departmentName: stateDept
          ? buildLocalizedString(
              stateDept.nameEn,
              stateDept.nameHi,
              stateDept.nameMr
            )
          : buildLocalizedString(
              `Department of Agriculture, ${st.nameEn}`,
              `कृषि विभाग, ${st.nameHi}`,
              `कृषी विभाग, ${st.nameMr}`
            ),
        districts: stDistricts,
        offices: [],
      };
    });
  }

  async getCoverageOverview(
    options: { snapshotDate?: string },
    now: Date
  ): Promise<CoverageSnapshotQueryResult> {
    const db = this.getDatabase();

    const [stateRows, snapshotRows, schemeRows] = await Promise.all([
      db
        .select()
        .from(states)
        .orderBy(asc(states.wave), asc(states.nameEn)),
      options.snapshotDate
        ? db
            .select()
            .from(coverageSnapshots)
            .where(eq(coverageSnapshots.snapshotDate, options.snapshotDate))
        : db
            .select()
            .from(coverageSnapshots)
            .orderBy(desc(coverageSnapshots.snapshotDate)),
      db
        .select({
          stateCode: schemes.stateCode,
          level: schemes.level,
          verificationState: schemeVersions.verificationState,
          expiresAt: schemeVersions.expiresAt,
        })
        .from(schemes)
        .leftJoin(
          schemeVersions,
          eq(schemes.currentVersionId, schemeVersions.id)
        ),
    ]);

    const latestSnapshotByState = new Map<
      string,
      typeof coverageSnapshots.$inferSelect
    >();
    for (const snap of snapshotRows) {
      if (!latestSnapshotByState.has(snap.stateCode)) {
        latestSnapshotByState.set(snap.stateCode, snap);
      }
    }

    const centralSchemes = schemeRows.filter((r) => r.level === "CENTRAL");
    const centralVerified = centralSchemes.filter(
      (r) =>
        r.verificationState === "VERIFIED" &&
        r.expiresAt !== null &&
        r.expiresAt.getTime() > now.getTime()
    ).length;
    const centralExpired = centralSchemes.filter(
      (r) =>
        r.verificationState === "VERIFIED" &&
        (r.expiresAt === null || r.expiresAt.getTime() <= now.getTime())
    ).length;
    const centralStale = centralSchemes.filter(
      (r) => r.verificationState === "STALE"
    ).length;
    const centralUnderReview = centralSchemes.filter(
      (r) => r.verificationState === "UNDER_REVIEW"
    ).length;
    const centralUnverified = centralSchemes.filter(
      (r) => !r.verificationState || r.verificationState === "UNVERIFIED"
    ).length;

    const statesSummary: StateCoverageSummary[] = stateRows.map((st) => {
      const snap = latestSnapshotByState.get(st.code);
      const stSchemes = schemeRows.filter((r) => r.stateCode === st.code);
      const verifiedLive = stSchemes.filter(
        (r) =>
          r.verificationState === "VERIFIED" &&
          r.expiresAt !== null &&
          r.expiresAt.getTime() > now.getTime()
      ).length;
      const underReviewLive = stSchemes.filter(
        (r) => r.verificationState === "UNDER_REVIEW"
      ).length;
      const staleLive = stSchemes.filter(
        (r) =>
          r.verificationState === "STALE" ||
          (r.verificationState === "VERIFIED" &&
            (r.expiresAt === null || r.expiresAt.getTime() <= now.getTime()))
      ).length;
      const unverifiedLive = stSchemes.filter(
        (r) => !r.verificationState || r.verificationState === "UNVERIFIED"
      ).length;

      return {
        code: st.code,
        name: buildLocalizedString(st.nameEn, st.nameHi, st.nameMr),
        type: st.type,
        wave: (st.wave <= 3 && st.wave >= 0 ? st.wave : 3) as 0 | 1 | 2 | 3,
        coverageStatus: (snap?.coverageStatus ??
          st.coverageStatus) as CoverageStatus,
        inventoryCount: Math.max(snap?.inventoryCount ?? 0, stSchemes.length),
        verifiedCount:
          stSchemes.length > 0 ? verifiedLive : (snap?.verifiedCount ?? 0),
        underReviewCount:
          stSchemes.length > 0
            ? underReviewLive
            : (snap?.underReviewCount ?? 0),
        staleCount:
          stSchemes.length > 0 ? staleLive : (snap?.staleCount ?? 0),
        unverifiedCount:
          stSchemes.length > 0
            ? unverifiedLive
            : (snap?.unverifiedCount ?? 0),
        lastFullReviewDate: st.lastFullReviewAt
          ? st.lastFullReviewAt.toISOString().slice(0, 10)
          : null,
        officialPortalUrl: st.officialPortalUrl,
      };
    });

    return {
      national: {
        centralVerified,
        centralStale,
        centralUnderReview,
        centralUnverified,
        centralExpired,
      },
      states: statesSummary,
    };
  }

  async checkHealth(): Promise<DatabaseHealthResult> {
    if (!process.env.DATABASE_URL || !process.env.DATABASE_URL.trim()) {
      return {
        configured: false,
        connected: false,
        status: "NOT_CONFIGURED",
        message: "Database is not configured.",
      };
    }

    const started = Date.now();
    let timeoutId: ReturnType<typeof setTimeout> | undefined;
    let timedOut = false;
    try {
      const pool = getPool();
      const queryPromise = pool.query("SELECT 1");
      queryPromise.then(
        () => {
          if (timedOut) {
            console.info("[db:health] Late query succeeded after timeout", {
              elapsedMs: Date.now() - started,
            });
          }
        },
        (lateErr) => {
          if (timedOut) {
            console.error("[db:health] Late query failure after timeout", {
              elapsedMs: Date.now() - started,
              ...formatSafeDbErrorLog(lateErr),
            });
          }
        }
      );

      const timeoutPromise = new Promise<never>((_, reject) => {
        timeoutId = setTimeout(() => {
          timedOut = true;
          reject(new Error("DB health check timed out after 1500ms"));
        }, 1500);
      });

      await Promise.race([queryPromise, timeoutPromise]);
      return {
        configured: true,
        connected: true,
        status: "CONNECTED",
        latencyMs: Date.now() - started,
      };
    } catch (err) {
      const latencyMs = Date.now() - started;
      console.error("[db:health] Database health check failed", {
        latencyMs,
        ...formatSafeDbErrorLog(err),
      });
      return {
        configured: true,
        connected: false,
        status: "UNAVAILABLE",
        latencyMs,
        message: "Database service is currently unreachable.",
      };
    } finally {
      if (timeoutId !== undefined) {
        clearTimeout(timeoutId);
      }
    }
  }
}

export const drizzlePublicDataRepository = new DrizzlePublicDataRepository();
