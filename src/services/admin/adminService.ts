import { desc, eq, ne } from "drizzle-orm";
import type { NodePgDatabase } from "drizzle-orm/node-postgres";
import { getDb, schema } from "@/db";
import {
  adminTotpCredentials,
  coverageSnapshots,
  departments,
  officialLinks,
  schemes,
  schemeTranslations,
  schemeVersions,
  sourceChanges,
  sources,
  states,
  syncRuns,
  users,
} from "@/db/schema";
import { isAllowlistedOfficialUrl } from "@/config/allowlist";
import type {
  AdminAuditEntry,
  AdminErrorReport,
  AdminSourceRecord,
  StateCoverageSummary,
} from "@/types/domain";

export interface AdminSchemeSummaryItem {
  id: string;
  slug: string;
  officialCode: string | null;
  level: string;
  stateCode: string | null;
  status: string;
  benefitType: string;
  maxBenefitInr: number;
  nameEn: string;
  nameHi: string;
  nameMr: string;
  shortBenefitEn: string;
  departmentNameEn: string;
  officialPortalUrl: string;
  latestVersionId: string | null;
  latestVersionNo: string | null;
  verificationState: string;
  createdBy: string;
  reviewedBy: string | null;
  verifiedAt: string | null;
  expiresAt: string | null;
  hiReviewed: boolean;
  mrReviewed: boolean;
}

export interface AdminDashboardOverview {
  kpis: {
    totalSchemes: number;
    verified: number;
    underReview: number;
    unverified: number;
    stale: number;
    openReports: number;
  };
  wave1States: StateCoverageSummary[];
  openReports: AdminErrorReport[];
  recentAudit: AdminAuditEntry[];
}

export interface AdminUsersAuditData {
  staffUsers: {
    id: string;
    name: string;
    email: string;
    role: string;
    isActive: boolean;
    totpEnabled?: boolean;
    lastLoginAt: string | null;
  }[];
  auditLogs: AdminAuditEntry[];
}

export interface AdminTranslationsMonitorData {
  staleOrExpiring: {
    schemeId: string;
    slug: string;
    nameEn: string;
    verificationState: string;
    expiresAt: string | null;
  }[];
  translations: {
    schemeId: string;
    versionId: string;
    nameEn: string;
    hiReviewState: "DRAFT" | "IN_REVIEW" | "APPROVED";
    mrReviewState: "DRAFT" | "IN_REVIEW" | "APPROVED";
  }[];
}

export interface AdminManagementRepository {
  getOverview(): Promise<AdminDashboardOverview>;
  listAdminSchemes(filters: {
    q?: string;
    verificationState?: string;
    limit?: number;
  }): Promise<AdminSchemeSummaryItem[]>;
  listSourcesWithLinks(): Promise<AdminSourceRecord[]>;
  runOfficialLinksHealthCheck(actorId: string): Promise<{ checkedCount: number }>;
  listCoverageStates(): Promise<StateCoverageSummary[]>;
  markStateReviewedToday(stateCode: string, actorId: string): Promise<{ stateCode: string; date: string }>;
  listTranslationsMonitor(): Promise<AdminTranslationsMonitorData>;
  setTranslationReviewState(input: {
    versionId: string;
    lang: "hi" | "mr";
    reviewed: boolean;
    reviewerId: string;
  }): Promise<{ versionId: string; lang: string; reviewState: string }>;
  listUsersAndAudit(): Promise<AdminUsersAuditData>;
  listErrorReports(): Promise<AdminErrorReport[]>;
  submitErrorReport(input: {
    schemeId?: string;
    schemeSlug?: string;
    schemeName?: string;
    category: AdminErrorReport["category"];
    description: string;
    suspiciousUrl?: string;
    reportedBy: string;
  }): Promise<AdminErrorReport>;
  updateErrorReportStatus(input: {
    reportId: string;
    status: AdminErrorReport["status"];
    resolutionNotes: string;
    actorId: string;
  }): Promise<AdminErrorReport | null>;
}

const REPORT_PREFIX = "[ERROR_REPORT]";

interface SerializedReportPayload {
  schemeId?: string;
  schemeSlug?: string;
  schemeName?: string;
  category: AdminErrorReport["category"];
  description: string;
  suspiciousUrl?: string;
  reportedBy: string;
  status: AdminErrorReport["status"];
  resolutionNotes?: string;
}

function parseReportChangeRow(row: {
  id: string;
  detectedAt: Date;
  diffSummary: string | null;
  triageState: string;
}): AdminErrorReport | null {
  if (!row.diffSummary || !row.diffSummary.startsWith(REPORT_PREFIX)) {
    return null;
  }
  try {
    const raw = JSON.parse(
      row.diffSummary.slice(REPORT_PREFIX.length).trim()
    ) as SerializedReportPayload;
    return {
      id: row.id,
      schemeId: raw.schemeId,
      schemeSlug: raw.schemeSlug,
      schemeName: raw.schemeName,
      category: raw.category,
      description: raw.description,
      suspiciousUrl: raw.suspiciousUrl,
      reportedBy: raw.reportedBy,
      reportedAt: row.detectedAt.toISOString().slice(0, 10),
      status: raw.status,
      resolutionNotes: raw.resolutionNotes,
    };
  } catch {
    return null;
  }
}

export class DrizzleAdminManagementRepository
  implements AdminManagementRepository
{
  private readonly getDatabase: () => NodePgDatabase<typeof schema>;

  constructor(getDatabase: () => NodePgDatabase<typeof schema> = getDb) {
    this.getDatabase = getDatabase;
  }

  async listAdminSchemes(
    filters: { q?: string; verificationState?: string; limit?: number } = {}
  ): Promise<AdminSchemeSummaryItem[]> {
    const db = this.getDatabase();
    const allSchemes = await db
      .select()
      .from(schemes)
      .orderBy(desc(schemes.updatedAt))
      .limit(filters.limit ?? 100);

    const allDepts = await db.select().from(departments);
    const allLinks = await db.select().from(officialLinks);
    const allVersions = await db
      .select()
      .from(schemeVersions)
      .orderBy(desc(schemeVersions.createdAt));
    const allTranslations = await db.select().from(schemeTranslations);

    const items: AdminSchemeSummaryItem[] = [];

    for (const sch of allSchemes) {
      const ver =
        allVersions.find((v) => v.id === sch.currentVersionId) ??
        allVersions.find((v) => v.schemeId === sch.id) ??
        null;
      const verState = ver?.verificationState ?? "UNVERIFIED";

      if (
        filters.verificationState &&
        filters.verificationState !== "ALL" &&
        verState !== filters.verificationState
      ) {
        continue;
      }

      const verTrs = ver
        ? allTranslations.filter((t) => t.versionId === ver.id)
        : [];
      const enTr = verTrs.find((t) => t.lang === "en");
      const hiTr = verTrs.find((t) => t.lang === "hi");
      const mrTr = verTrs.find((t) => t.lang === "mr");
      const dept = allDepts.find((d) => d.id === sch.departmentId);
      const link = allLinks.find((l) => l.id === sch.officialLinkId);

      const nameEn = enTr?.title ?? sch.slug;
      if (filters.q && filters.q.trim()) {
        const q = filters.q.trim().toLowerCase();
        const hay = `${nameEn} ${sch.slug} ${sch.officialCode ?? ""}`.toLowerCase();
        if (!hay.includes(q)) continue;
      }

      items.push({
        id: sch.id,
        slug: sch.slug,
        officialCode: sch.officialCode,
        level: sch.level,
        stateCode: sch.stateCode,
        status: sch.status,
        benefitType: sch.benefitType,
        maxBenefitInr: sch.maxBenefitInr,
        nameEn,
        nameHi: hiTr?.title ?? nameEn,
        nameMr: mrTr?.title ?? nameEn,
        shortBenefitEn: enTr?.shortBenefit ?? "",
        departmentNameEn: dept?.nameEn ?? "Agriculture Department",
        officialPortalUrl: link?.url ?? "",
        latestVersionId: ver?.id ?? null,
        latestVersionNo: ver?.versionNo ?? null,
        verificationState: verState,
        createdBy: ver?.createdBy ?? "System",
        reviewedBy: ver?.reviewedBy ?? null,
        verifiedAt: ver?.verifiedAt ? ver.verifiedAt.toISOString().slice(0, 10) : null,
        expiresAt: ver?.expiresAt ? ver.expiresAt.toISOString().slice(0, 10) : null,
        hiReviewed: hiTr?.reviewState === "APPROVED",
        mrReviewed: mrTr?.reviewState === "APPROVED",
      });
    }

    return items;
  }

  async listCoverageStates(): Promise<StateCoverageSummary[]> {
    const db = this.getDatabase();
    const stateRows = await db.select().from(states);
    const snapRows = await db
      .select()
      .from(coverageSnapshots)
      .orderBy(desc(coverageSnapshots.snapshotDate));

    return stateRows.map((st) => {
      const snap = snapRows.find((s) => s.stateCode === st.code);
      const verified = snap?.verifiedCount ?? 0;
      const inventory = snap?.inventoryCount ?? 0;
      const underReview = snap?.underReviewCount ?? 0;
      const stale = snap?.staleCount ?? 0;
      return {
        code: st.code,
        name: { en: st.nameEn, hi: st.nameHi, mr: st.nameMr },
        type: st.type,
        wave: (st.wave as 0 | 1 | 2 | 3),
        coverageStatus: snap?.coverageStatus ?? "NOT_STARTED",
        inventoryCount: inventory,
        verifiedCount: verified,
        underReviewCount: underReview,
        staleCount: stale,
        unverifiedCount: Math.max(0, inventory - verified - underReview - stale),
        lastFullReviewDate: snap?.snapshotDate ?? null,
        officialPortalUrl: st.officialPortalUrl ?? "",
      };
    });
  }

  async markStateReviewedToday(
    stateCode: string,
    actorId: string
  ): Promise<{ stateCode: string; date: string }> {
    const db = this.getDatabase();
    const today = new Date().toISOString().slice(0, 10);
    const existing = await db
      .select()
      .from(coverageSnapshots)
      .where(eq(coverageSnapshots.stateCode, stateCode.toUpperCase()))
      .orderBy(desc(coverageSnapshots.snapshotDate))
      .limit(1);

    const prev = existing[0];
    await db
      .insert(coverageSnapshots)
      .values({
        snapshotDate: today,
        stateCode: stateCode.toUpperCase(),
        inventoryCount: prev?.inventoryCount ?? 0,
        verifiedCount: prev?.verifiedCount ?? 0,
        underReviewCount: prev?.underReviewCount ?? 0,
        staleCount: prev?.staleCount ?? 0,
        unverifiedCount: prev?.unverifiedCount ?? 0,
        coverageStatus: prev?.coverageStatus ?? "NOT_STARTED",
      })
      .onConflictDoUpdate({
        target: [coverageSnapshots.snapshotDate, coverageSnapshots.stateCode],
        set: {
          coverageStatus: prev?.coverageStatus ?? "NOT_STARTED",
        },
      });

    await db.insert(syncRuns).values({
      sourceSystem: "MANUAL",
      status: "COMPLETED",
      mode: "IMPORT",
      triggeredBy: actorId,
      summary: { action: "STATE_REVIEW_MARKED", stateCode: stateCode.toUpperCase(), date: today },
      finishedAt: new Date(),
    });

    return { stateCode: stateCode.toUpperCase(), date: today };
  }

  async listSourcesWithLinks(): Promise<AdminSourceRecord[]> {
    const db = this.getDatabase();
    const srcRows = await db
      .select()
      .from(sources)
      .orderBy(desc(sources.retrievedAt))
      .limit(100);
    const linkRows = await db.select().from(officialLinks);
    const changeRows = await db
      .select()
      .from(sourceChanges)
      .orderBy(desc(sourceChanges.detectedAt));

    return srcRows.map((src) => {
      const link = linkRows.find((l) => l.url === src.url);
      const latestChange = changeRows.find(
        (c) => c.sourceId === src.id && (!c.diffSummary || !c.diffSummary.startsWith(REPORT_PREFIX))
      );
      return {
        id: src.id,
        title: src.title,
        publisher: src.publisher,
        kind: src.kind,
        url: src.url,
        docRef: src.docRef ?? undefined,
        retrievedAt: src.retrievedAt.toISOString().slice(0, 10),
        linkedSchemeSlugs: [],
        linkHealth: link?.health ?? "OK",
        lastCheckedAt: link?.lastCheckedAt
          ? link.lastCheckedAt.toISOString().slice(0, 10)
          : src.retrievedAt.toISOString().slice(0, 10),
        ...(latestChange
          ? {
              changeDetected: {
                detectedAt: latestChange.detectedAt.toISOString().slice(0, 10),
                summary: latestChange.diffSummary ?? "Change detected",
                triageState:
                  latestChange.triageState === "IGNORED"
                    ? "ACTIONED"
                    : latestChange.triageState,
              },
            }
          : {}),
      };
    });
  }

  async runOfficialLinksHealthCheck(
    actorId: string
  ): Promise<{ checkedCount: number }> {
    const db = this.getDatabase();
    const links = await db.select().from(officialLinks);
    const now = new Date();
    for (const link of links) {
      const allow = isAllowlistedOfficialUrl(link.url);
      await db
        .update(officialLinks)
        .set({
          allowlisted: allow.allowed,
          lastCheckedAt: now,
          health: allow.allowed ? "OK" : "BROKEN",
          httpStatus: allow.allowed ? 200 : 400,
        })
        .where(eq(officialLinks.id, link.id));
    }

    await db.insert(syncRuns).values({
      sourceSystem: "MANUAL",
      status: "COMPLETED",
      mode: "IMPORT",
      triggeredBy: actorId,
      fetchedCount: links.length,
      summary: { action: "LINK_HEALTH_CHECK", checkedCount: links.length },
      finishedAt: now,
    });

    return { checkedCount: links.length };
  }

  async listTranslationsMonitor(): Promise<AdminTranslationsMonitorData> {
    const db = this.getDatabase();
    const allSchemes = await db.select().from(schemes);
    const allVersions = await db
      .select()
      .from(schemeVersions)
      .orderBy(desc(schemeVersions.createdAt));
    const allTranslations = await db.select().from(schemeTranslations);

    const staleThreshold = new Date(Date.now() + 21 * 86_400_000);
    const staleOrExpiring: AdminTranslationsMonitorData["staleOrExpiring"] = [];
    const translations: AdminTranslationsMonitorData["translations"] = [];

    for (const sch of allSchemes) {
      const ver =
        allVersions.find((v) => v.id === sch.currentVersionId) ??
        allVersions.find((v) => v.schemeId === sch.id);
      if (!ver) continue;

      const trs = allTranslations.filter((t) => t.versionId === ver.id);
      const en = trs.find((t) => t.lang === "en");
      const hi = trs.find((t) => t.lang === "hi");
      const mr = trs.find((t) => t.lang === "mr");
      const nameEn = en?.title ?? sch.slug;

      if (
        ver.verificationState === "STALE" ||
        (ver.expiresAt && ver.expiresAt <= staleThreshold)
      ) {
        staleOrExpiring.push({
          schemeId: sch.id,
          slug: sch.slug,
          nameEn,
          verificationState: ver.verificationState,
          expiresAt: ver.expiresAt ? ver.expiresAt.toISOString().slice(0, 10) : null,
        });
      }

      translations.push({
        schemeId: sch.id,
        versionId: ver.id,
        nameEn,
        hiReviewState: (hi?.reviewState ?? "DRAFT") as "DRAFT" | "IN_REVIEW" | "APPROVED",
        mrReviewState: (mr?.reviewState ?? "DRAFT") as "DRAFT" | "IN_REVIEW" | "APPROVED",
      });
    }

    return { staleOrExpiring, translations };
  }

  async setTranslationReviewState(input: {
    versionId: string;
    lang: "hi" | "mr";
    reviewed: boolean;
    reviewerId: string;
  }): Promise<{ versionId: string; lang: string; reviewState: string }> {
    const db = this.getDatabase();
    const reviewState = input.reviewed ? "APPROVED" : "DRAFT";
    const existing = await db
      .select()
      .from(schemeTranslations)
      .where(eq(schemeTranslations.versionId, input.versionId));

    const match = existing.find((t) => t.lang === input.lang);
    if (match) {
      await db
        .update(schemeTranslations)
        .set({
          reviewState,
          reviewerId: input.reviewerId,
          reviewedAt: new Date(),
        })
        .where(eq(schemeTranslations.id, match.id));
    }

    return {
      versionId: input.versionId,
      lang: input.lang,
      reviewState,
    };
  }

  async listUsersAndAudit(): Promise<AdminUsersAuditData> {
    const db = this.getDatabase();
    const staffRows = await db
      .select()
      .from(users)
      .where(ne(users.role, "FARMER"))
      .orderBy(desc(users.createdAt));

    const totpRows = await db
      .select({
        userId: adminTotpCredentials.userId,
        totpEnabled: adminTotpCredentials.totpEnabled,
      })
      .from(adminTotpCredentials);
    const totpByUserId = new Map(
      totpRows.map((row) => [row.userId, row.totpEnabled])
    );

    const runRows = await db
      .select()
      .from(syncRuns)
      .orderBy(desc(syncRuns.startedAt))
      .limit(50);

    const auditLogs: AdminAuditEntry[] = runRows.map((run) => ({
      id: run.id,
      actor: run.triggeredBy,
      role: "STAFF",
      action: `${run.sourceSystem}_${run.mode}_${run.status}`,
      entityType: "SOURCE",
      entityName: run.sourceSystem,
      summary:
        run.errorMessage ??
        `Fetched ${run.fetchedCount}, created ${run.createdCount}, updated ${run.updatedCount}, skipped ${run.skippedCount}`,
      timestamp: run.startedAt.toISOString().slice(0, 16).replace("T", " ") + " UTC",
    }));

    return {
      staffUsers: staffRows.map((u) => ({
        id: u.id,
        name: u.displayName ?? "Staff User",
        email: u.email ?? "",
        role: u.role,
        isActive: u.isActive,
        totpEnabled: totpByUserId.get(u.id) ?? false,
        lastLoginAt: u.lastLoginAt ? u.lastLoginAt.toISOString() : null,
      })),
      auditLogs,
    };
  }

  async listErrorReports(): Promise<AdminErrorReport[]> {
    const db = this.getDatabase();
    const rows = await db
      .select()
      .from(sourceChanges)
      .orderBy(desc(sourceChanges.detectedAt))
      .limit(100);

    return rows
      .map(parseReportChangeRow)
      .filter((r): r is AdminErrorReport => r !== null);
  }

  async submitErrorReport(input: {
    schemeId?: string;
    schemeSlug?: string;
    schemeName?: string;
    category: AdminErrorReport["category"];
    description: string;
    suspiciousUrl?: string;
    reportedBy: string;
  }): Promise<AdminErrorReport> {
    const db = this.getDatabase();
    const existingSources = await db.select().from(sources).limit(1);
    let anchorSource = existingSources[0];
    if (!anchorSource) {
      const inserted = await db
        .insert(sources)
        .values({
          title: "KisanSetu Citizen Error Reporting Log",
          publisher: "KisanSetu Platform",
          kind: "PORTAL",
          url: "https://india.gov.in/",
          retrievedAt: new Date(),
        })
        .returning();
      anchorSource = inserted[0]!;
    }

    const payload: SerializedReportPayload = {
      ...input,
      status: "NEW",
    };

    const [created] = await db
      .insert(sourceChanges)
      .values({
        sourceId: anchorSource.id,
        diffSummary: `${REPORT_PREFIX} ${JSON.stringify(payload)}`,
        triageState: "NEW",
        assessedBy: input.reportedBy,
      })
      .returning();

    return {
      id: created!.id,
      ...payload,
      reportedAt: created!.detectedAt.toISOString().slice(0, 10),
    };
  }

  async updateErrorReportStatus(input: {
    reportId: string;
    status: AdminErrorReport["status"];
    resolutionNotes: string;
    actorId: string;
  }): Promise<AdminErrorReport | null> {
    const db = this.getDatabase();
    const rows = await db
      .select()
      .from(sourceChanges)
      .where(eq(sourceChanges.id, input.reportId))
      .limit(1);
    const existing = rows[0];
    if (!existing) return null;
    const parsed = parseReportChangeRow(existing);
    if (!parsed) return null;

    const updatedPayload: SerializedReportPayload = {
      schemeId: parsed.schemeId,
      schemeSlug: parsed.schemeSlug,
      schemeName: parsed.schemeName,
      category: parsed.category,
      description: parsed.description,
      suspiciousUrl: parsed.suspiciousUrl,
      reportedBy: parsed.reportedBy,
      status: input.status,
      resolutionNotes: input.resolutionNotes,
    };

    const triageState =
      input.status === "RESOLVED"
        ? "ACTIONED"
        : input.status === "DISMISSED"
          ? "IGNORED"
          : input.status === "TRIAGING"
            ? "ASSESSED"
            : "NEW";

    const [saved] = await db
      .update(sourceChanges)
      .set({
        diffSummary: `${REPORT_PREFIX} ${JSON.stringify(updatedPayload)}`,
        triageState,
        assessedBy: input.actorId,
      })
      .where(eq(sourceChanges.id, input.reportId))
      .returning();

    return parseReportChangeRow(saved!) ?? null;
  }

  async getOverview(): Promise<AdminDashboardOverview> {
    const [schemeItems, stateRows, reports, auditData] = await Promise.all([
      this.listAdminSchemes({ limit: 500 }),
      this.listCoverageStates(),
      this.listErrorReports(),
      this.listUsersAndAudit(),
    ]);

    return {
      kpis: {
        totalSchemes: schemeItems.length,
        verified: schemeItems.filter((s) => s.verificationState === "VERIFIED").length,
        underReview: schemeItems.filter((s) => s.verificationState === "UNDER_REVIEW").length,
        unverified: schemeItems.filter((s) => s.verificationState === "UNVERIFIED").length,
        stale: schemeItems.filter((s) => s.verificationState === "STALE").length,
        openReports: reports.filter((r) => r.status === "NEW" || r.status === "TRIAGING").length,
      },
      wave1States: stateRows.filter((s) => s.wave === 1),
      openReports: reports.filter((r) => r.status === "NEW" || r.status === "TRIAGING"),
      recentAudit: auditData.auditLogs.slice(0, 6),
    };
  }
}

export const drizzleAdminManagementRepository =
  new DrizzleAdminManagementRepository();
