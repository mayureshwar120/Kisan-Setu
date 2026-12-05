import { and, asc, desc, eq, lte } from "drizzle-orm";
import type { NodePgDatabase } from "drizzle-orm/node-postgres";
import { getDb, schema } from "@/db";
import {
  citations,
  coverageSnapshots,
  officialLinks,
  schemes,
  schemeVersions,
  sourceChanges,
  sources,
} from "@/db/schema";
import { isAllowlistedOfficialUrl } from "@/config/allowlist";

export class NonOfficialSourceUrlError extends Error {
  readonly code = "NON_OFFICIAL_SOURCE_URL";
  readonly hostname: string;

  constructor(url: string, hostname: string) {
    super(
      `Source URL "${url}" (host "${hostname || "invalid"}") is not on the official government domain allowlist.`
    );
    this.name = "NonOfficialSourceUrlError";
    this.hostname = hostname;
  }
}

export class SourceNotFoundError extends Error {
  readonly code = "SOURCE_NOT_FOUND";
  constructor(sourceId: string) {
    super(`Source "${sourceId}" was not found.`);
    this.name = "SourceNotFoundError";
  }
}

export type SourceKind =
  | "GAZETTE"
  | "GUIDELINE"
  | "PORTAL"
  | "CIRCULAR"
  | "OPEN_DATA";

export type CitationEntityType =
  | "SCHEME_VERSION"
  | "ELIGIBILITY_RULE"
  | "BENEFIT_FORMULA"
  | "DOCUMENT_REQUIREMENT"
  | "FAQ";

export type TriageState = "NEW" | "ASSESSED" | "ACTIONED" | "IGNORED";

export type ExpiryStatus = "ACTIVE" | "EXPIRING_SOON" | "EXPIRED" | "NO_EXPIRY";

export interface RegisterSourceInput {
  title: string;
  publisher: string;
  kind: SourceKind;
  url: string;
  docRef?: string;
  retrievedAt: Date;
  contentHash?: string;
  archiveUri?: string;
  requireAllowlisted?: boolean;
}

export interface SourceRecord {
  id: string;
  title: string;
  publisher: string;
  kind: SourceKind;
  url: string;
  docRef: string | null;
  retrievedAt: Date;
  contentHash: string | null;
  archiveUri: string | null;
  createdAt: Date;
}

export interface CitationRecord {
  id: string;
  entityType: CitationEntityType;
  entityId: string;
  sourceId: string;
  locator: string | null;
  createdAt: Date;
}

export interface SourceChangeRecord {
  id: string;
  sourceId: string;
  detectedAt: Date;
  previousHash: string | null;
  newHash: string | null;
  diffSummary: string | null;
  diffUri: string | null;
  triageState: TriageState;
  assessedBy: string | null;
}

export interface VersionVerificationTrackingItem {
  versionId: string;
  schemeId: string;
  schemeSlug: string;
  versionNo: string;
  verificationState: string;
  primarySourceId: string;
  createdBy: string;
  reviewedBy: string | null;
  verifiedAt: string | null;
  expiresAt: string | null;
  expiryStatus: ExpiryStatus;
  daysUntilExpiry: number | null;
}

export interface SourceManagementRepository {
  insertSource(input: RegisterSourceInput): Promise<SourceRecord>;
  listSources(filters: {
    kind?: SourceKind;
    limit: number;
    offset: number;
  }): Promise<SourceRecord[]>;
  findSourceById(sourceId: string): Promise<SourceRecord | null>;
  insertCitation(input: {
    entityType: CitationEntityType;
    entityId: string;
    sourceId: string;
    locator?: string;
  }): Promise<CitationRecord>;
  listCitations(
    entityType: CitationEntityType,
    entityId: string
  ): Promise<(CitationRecord & { source: SourceRecord })[]>;
  insertSourceChange(input: {
    sourceId: string;
    previousHash?: string;
    newHash?: string;
    diffSummary: string;
    diffUri?: string;
  }): Promise<SourceChangeRecord>;
  listSourceChanges(filters: {
    sourceId?: string;
    triageState?: TriageState;
    limit: number;
  }): Promise<SourceChangeRecord[]>;
  updateSourceChangeTriage(
    changeId: string,
    input: { triageState: TriageState; assessedBy: string }
  ): Promise<SourceChangeRecord | null>;
  listSchemeVersionsForTracking(): Promise<
    {
      versionId: string;
      schemeId: string;
      schemeSlug: string;
      versionNo: string;
      verificationState: string;
      primarySourceId: string;
      createdBy: string;
      reviewedBy: string | null;
      verifiedAt: Date | null;
      expiresAt: Date | null;
    }[]
  >;
  markExpiredVerifiedVersionsStale(asOf: Date): Promise<{ versionId: string }[]>;
}

/**
 * Classifies a scheme version's expiry state relative to `asOf` and `withinDays`.
 */
export function classifyVersionExpiry(
  expiresAt: Date | string | null | undefined,
  withinDays = 30,
  asOf: Date = new Date()
): { expiryStatus: ExpiryStatus; daysUntilExpiry: number | null } {
  if (!expiresAt) {
    return { expiryStatus: "NO_EXPIRY", daysUntilExpiry: null };
  }
  const expDate = expiresAt instanceof Date ? expiresAt : new Date(expiresAt);
  if (Number.isNaN(expDate.getTime())) {
    return { expiryStatus: "NO_EXPIRY", daysUntilExpiry: null };
  }

  const diffMs = expDate.getTime() - asOf.getTime();
  const daysUntilExpiry = Math.ceil(diffMs / 86_400_000);

  if (diffMs <= 0) {
    return { expiryStatus: "EXPIRED", daysUntilExpiry };
  }
  if (daysUntilExpiry <= withinDays) {
    return { expiryStatus: "EXPIRING_SOON", daysUntilExpiry };
  }
  return { expiryStatus: "ACTIVE", daysUntilExpiry };
}

export class DrizzleSourceManagementRepository
  implements SourceManagementRepository
{
  private readonly getDatabase: () => NodePgDatabase<typeof schema>;

  constructor(getDatabase: () => NodePgDatabase<typeof schema> = getDb) {
    this.getDatabase = getDatabase;
  }

  async insertSource(input: RegisterSourceInput): Promise<SourceRecord> {
    const db = this.getDatabase();
    const [row] = await db
      .insert(sources)
      .values({
        title: input.title,
        publisher: input.publisher,
        kind: input.kind,
        url: input.url,
        docRef: input.docRef ?? null,
        retrievedAt: input.retrievedAt,
        contentHash: input.contentHash ?? null,
        archiveUri: input.archiveUri ?? null,
      })
      .returning();
    return row!;
  }

  async listSources(filters: {
    kind?: SourceKind;
    limit: number;
    offset: number;
  }): Promise<SourceRecord[]> {
    const db = this.getDatabase();
    const query = db
      .select()
      .from(sources)
      .orderBy(desc(sources.retrievedAt))
      .limit(filters.limit)
      .offset(filters.offset);

    if (filters.kind) {
      return db
        .select()
        .from(sources)
        .where(eq(sources.kind, filters.kind))
        .orderBy(desc(sources.retrievedAt))
        .limit(filters.limit)
        .offset(filters.offset);
    }
    return query;
  }

  async findSourceById(sourceId: string): Promise<SourceRecord | null> {
    const db = this.getDatabase();
    const [row] = await db
      .select()
      .from(sources)
      .where(eq(sources.id, sourceId))
      .limit(1);
    return row ?? null;
  }

  async insertCitation(input: {
    entityType: CitationEntityType;
    entityId: string;
    sourceId: string;
    locator?: string;
  }): Promise<CitationRecord> {
    const db = this.getDatabase();
    const [row] = await db
      .insert(citations)
      .values({
        entityType: input.entityType,
        entityId: input.entityId,
        sourceId: input.sourceId,
        locator: input.locator ?? null,
      })
      .returning();
    return row!;
  }

  async listCitations(
    entityType: CitationEntityType,
    entityId: string
  ): Promise<(CitationRecord & { source: SourceRecord })[]> {
    const db = this.getDatabase();
    const rows = await db
      .select({
        citation: citations,
        source: sources,
      })
      .from(citations)
      .innerJoin(sources, eq(citations.sourceId, sources.id))
      .where(
        and(
          eq(citations.entityType, entityType),
          eq(citations.entityId, entityId)
        )
      )
      .orderBy(asc(citations.createdAt));

    return rows.map((r) => ({
      ...r.citation,
      source: r.source,
    }));
  }

  async insertSourceChange(input: {
    sourceId: string;
    previousHash?: string;
    newHash?: string;
    diffSummary: string;
    diffUri?: string;
  }): Promise<SourceChangeRecord> {
    const db = this.getDatabase();
    const [row] = await db
      .insert(sourceChanges)
      .values({
        sourceId: input.sourceId,
        previousHash: input.previousHash ?? null,
        newHash: input.newHash ?? null,
        diffSummary: input.diffSummary,
        diffUri: input.diffUri ?? null,
        triageState: "NEW",
      })
      .returning();
    return row!;
  }

  async listSourceChanges(filters: {
    sourceId?: string;
    triageState?: TriageState;
    limit: number;
  }): Promise<SourceChangeRecord[]> {
    const db = this.getDatabase();
    const conditions = [];
    if (filters.sourceId) {
      conditions.push(eq(sourceChanges.sourceId, filters.sourceId));
    }
    if (filters.triageState) {
      conditions.push(eq(sourceChanges.triageState, filters.triageState));
    }

    return db
      .select()
      .from(sourceChanges)
      .where(conditions.length > 0 ? and(...conditions) : undefined)
      .orderBy(desc(sourceChanges.detectedAt))
      .limit(filters.limit);
  }

  async updateSourceChangeTriage(
    changeId: string,
    input: { triageState: TriageState; assessedBy: string }
  ): Promise<SourceChangeRecord | null> {
    const db = this.getDatabase();
    const [row] = await db
      .update(sourceChanges)
      .set({
        triageState: input.triageState,
        assessedBy: input.assessedBy,
      })
      .where(eq(sourceChanges.id, changeId))
      .returning();
    return row ?? null;
  }

  async listSchemeVersionsForTracking() {
    const db = this.getDatabase();
    const rows = await db
      .select({
        versionId: schemeVersions.id,
        schemeId: schemeVersions.schemeId,
        schemeSlug: schemes.slug,
        versionNo: schemeVersions.versionNo,
        verificationState: schemeVersions.verificationState,
        primarySourceId: schemeVersions.primarySourceId,
        createdBy: schemeVersions.createdBy,
        reviewedBy: schemeVersions.reviewedBy,
        verifiedAt: schemeVersions.verifiedAt,
        expiresAt: schemeVersions.expiresAt,
      })
      .from(schemeVersions)
      .innerJoin(schemes, eq(schemeVersions.schemeId, schemes.id))
      .orderBy(asc(schemeVersions.expiresAt));

    return rows;
  }

  async markExpiredVerifiedVersionsStale(asOf: Date) {
    const db = this.getDatabase();
    const updated = await db
      .update(schemeVersions)
      .set({ verificationState: "STALE" })
      .where(
        and(
          eq(schemeVersions.verificationState, "VERIFIED"),
          lte(schemeVersions.expiresAt, asOf)
        )
      )
      .returning({ versionId: schemeVersions.id });
    return updated;
  }
}

export const drizzleSourceManagementRepository =
  new DrizzleSourceManagementRepository();

export async function registerSource(
  input: RegisterSourceInput,
  repo: SourceManagementRepository = drizzleSourceManagementRepository
) {
  if (input.requireAllowlisted) {
    const { allowed, hostname } = isAllowlistedOfficialUrl(input.url);
    if (!allowed) {
      throw new NonOfficialSourceUrlError(input.url, hostname);
    }
  }
  return repo.insertSource(input);
}

export async function listOfficialSources(
  filters: { kind?: SourceKind; limit?: number; offset?: number } = {},
  repo: SourceManagementRepository = drizzleSourceManagementRepository
) {
  const items = await repo.listSources({
    kind: filters.kind,
    limit: filters.limit ?? 50,
    offset: filters.offset ?? 0,
  });

  return items.map((src) => ({
    ...src,
    allowlisted: isAllowlistedOfficialUrl(src.url).allowed,
    retrievedAt: src.retrievedAt.toISOString(),
    createdAt: src.createdAt.toISOString(),
  }));
}

export async function registerOfficialLink(url: string) {
  const db = getDb();
  const { allowed, hostname } = isAllowlistedOfficialUrl(url);

  const existing = await db
    .select()
    .from(officialLinks)
    .where(eq(officialLinks.url, url))
    .limit(1);

  if (existing[0]) {
    return existing[0];
  }

  const [created] = await db
    .insert(officialLinks)
    .values({
      url,
      domain: hostname || "unknown",
      allowlisted: allowed,
      lastCheckedAt: new Date(),
      health: "OK",
    })
    .returning();

  return created!;
}

export async function addCitation(
  input: {
    entityType: CitationEntityType;
    entityId: string;
    sourceId: string;
    locator?: string;
  },
  repo: SourceManagementRepository = drizzleSourceManagementRepository
) {
  const source = await repo.findSourceById(input.sourceId);
  if (!source) {
    throw new SourceNotFoundError(input.sourceId);
  }
  return repo.insertCitation(input);
}

export async function listEntityCitations(
  entityType: CitationEntityType,
  entityId: string,
  repo: SourceManagementRepository = drizzleSourceManagementRepository
) {
  return repo.listCitations(entityType, entityId);
}

export async function recordSourceChange(
  input: {
    sourceId: string;
    previousHash?: string;
    newHash?: string;
    diffSummary: string;
    diffUri?: string;
  },
  repo: SourceManagementRepository = drizzleSourceManagementRepository
) {
  const source = await repo.findSourceById(input.sourceId);
  if (!source) {
    throw new SourceNotFoundError(input.sourceId);
  }
  return repo.insertSourceChange(input);
}

export async function listRecordedSourceChanges(
  filters: {
    sourceId?: string;
    triageState?: TriageState;
    limit?: number;
  } = {},
  repo: SourceManagementRepository = drizzleSourceManagementRepository
) {
  return repo.listSourceChanges({
    sourceId: filters.sourceId,
    triageState: filters.triageState,
    limit: filters.limit ?? 50,
  });
}

export async function triageRecordedSourceChange(
  changeId: string,
  input: { triageState: TriageState; assessedBy: string },
  repo: SourceManagementRepository = drizzleSourceManagementRepository
) {
  return repo.updateSourceChangeTriage(changeId, input);
}

export async function getVerificationAndExpiryReport(
  options: { withinDays?: number; includeExpired?: boolean; asOf?: Date } = {},
  repo: SourceManagementRepository = drizzleSourceManagementRepository
): Promise<{
  asOf: string;
  withinDays: number;
  summary: {
    totalTracked: number;
    active: number;
    expiringSoon: number;
    expired: number;
    noExpiry: number;
  };
  items: VersionVerificationTrackingItem[];
}> {
  const asOf = options.asOf ?? new Date();
  const withinDays = options.withinDays ?? 30;
  const includeExpired = options.includeExpired ?? true;

  const rows = await repo.listSchemeVersionsForTracking();

  const mapped: VersionVerificationTrackingItem[] = rows.map((row) => {
    const { expiryStatus, daysUntilExpiry } = classifyVersionExpiry(
      row.expiresAt,
      withinDays,
      asOf
    );

    return {
      versionId: row.versionId,
      schemeId: row.schemeId,
      schemeSlug: row.schemeSlug,
      versionNo: row.versionNo,
      verificationState: row.verificationState,
      primarySourceId: row.primarySourceId,
      createdBy: row.createdBy,
      reviewedBy: row.reviewedBy,
      verifiedAt: row.verifiedAt ? row.verifiedAt.toISOString() : null,
      expiresAt: row.expiresAt ? row.expiresAt.toISOString() : null,
      expiryStatus,
      daysUntilExpiry,
    };
  });

  const summary = {
    totalTracked: mapped.length,
    active: mapped.filter((m) => m.expiryStatus === "ACTIVE").length,
    expiringSoon: mapped.filter((m) => m.expiryStatus === "EXPIRING_SOON").length,
    expired: mapped.filter((m) => m.expiryStatus === "EXPIRED").length,
    noExpiry: mapped.filter((m) => m.expiryStatus === "NO_EXPIRY").length,
  };

  const items = includeExpired
    ? mapped
    : mapped.filter((m) => m.expiryStatus !== "EXPIRED");

  return {
    asOf: asOf.toISOString(),
    withinDays,
    summary,
    items,
  };
}

export async function markExpiredVersionsStale(
  asOf: Date = new Date(),
  repo: SourceManagementRepository = drizzleSourceManagementRepository
) {
  return repo.markExpiredVerifiedVersionsStale(asOf);
}

export async function upsertCoverageSnapshot(input: {
  snapshotDate: string;
  stateCode: string;
  inventoryCount: number;
  verifiedCount: number;
  underReviewCount: number;
  staleCount: number;
  unverifiedCount: number;
  coverageStatus:
    | "NOT_STARTED"
    | "INVENTORY_COMPLETE"
    | "PARTIALLY_VERIFIED"
    | "CORE_VERIFIED"
    | "COMPREHENSIVELY_REVIEWED";
}) {
  const db = getDb();
  const [row] = await db
    .insert(coverageSnapshots)
    .values(input)
    .onConflictDoUpdate({
      target: [coverageSnapshots.snapshotDate, coverageSnapshots.stateCode],
      set: {
        inventoryCount: input.inventoryCount,
        verifiedCount: input.verifiedCount,
        underReviewCount: input.underReviewCount,
        staleCount: input.staleCount,
        unverifiedCount: input.unverifiedCount,
        coverageStatus: input.coverageStatus,
      },
    })
    .returning();

  return row!;
}
