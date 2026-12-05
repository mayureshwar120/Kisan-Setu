import type {
  Scheme,
  StateUTInfo,
} from "@/types/domain";
import type {
  CoverageSnapshotQueryResult,
  DatabaseHealthResult,
  PublicDataRepository,
  PublicSchemeQueryResult,
} from "@/services/schemes/publicSchemeRepository";
import type {
  CitationEntityType,
  CitationRecord,
  RegisterSourceInput,
  SourceChangeRecord,
  SourceKind,
  SourceManagementRepository,
  SourceRecord,
  TriageState,
} from "@/services/sources/sourceService";

export const TEST_NOW = new Date("2026-12-04T10:00:00.000Z");

export function createTestSchemes(): Scheme[] {
  const futureExpiry = "2027-03-04T00:00:00.000Z";
  const pastExpiry = "2026-11-01T00:00:00.000Z";

  const baseSource = {
    id: "11111111-1111-4111-8111-111111111111",
    title: "Official Scheme Guidelines",
    publisher: "Ministry of Agriculture, GoI",
    kind: "GUIDELINE" as const,
    url: "https://agricoop.gov.in/guidelines",
    docRef: "GOI-2026-01",
    retrievedAt: "2026-11-15T00:00:00.000Z",
    locator: "Section 3",
  };

  return [
    {
      id: "sch-verified-central-1",
      slug: "pm-kisan-verified-test",
      officialCode: "PM-KISAN",
      name: {
        en: "PM Kisan Income Support",
        hi: "पीएम किसान आय सहायता",
        mr: "पीएम किसान उत्पन्न सहाय्य",
        hiReviewed: true,
        mrReviewed: true,
      },
      shortBenefit: {
        en: "₹6,000 per year direct cash support",
        hi: "₹6,000 प्रति वर्ष नकद सहायता",
        mr: "दरवर्षी ₹६,००० थेट मदत",
      },
      summary30Sec: {
        en: "Annual income support for landholding farmers.",
        hi: "भूमिधारी किसानों के लिए वार्षिक सहायता।",
        mr: "शेतकऱ्यांसाठी वार्षिक उत्पन्न मदत.",
      },
      whoIsItFor: {
        en: "Landholding farmers",
        hi: "भूमिधारी किसान",
        mr: "जमीनधारक शेतकरी",
      },
      level: "CENTRAL",
      department: {
        en: "Dept of Agriculture",
        hi: "कृषि विभाग",
        mr: "कृषी विभाग",
      },
      sectors: ["income-support"],
      benefitType: "DIRECT_CASH",
      targetFarmerTypes: ["MARGINAL", "SMALL"],
      status: "ONGOING",
      maxBenefitInr: 6000,
      officialPortalUrl: "https://pmkisan.gov.in",
      officialDomain: "pmkisan.gov.in",
      trust: {
        class: "VERIFIED",
        verificationState: "VERIFIED",
        verifiedAt: "2026-11-20T00:00:00.000Z",
        expiresAt: futureExpiry,
        schemeVersion: "v1.0",
        sources: [baseSource],
      },
      createdBy: "steward_asha",
      reviewedBy: "reviewer_vikram",
      rules: [
        {
          id: "r-tenure",
          field: "tenure",
          operator: "IN",
          value: ["OWNER", "JOINT_FAMILY"],
          severity: "HARD",
          label: {
            en: "Land owner required",
            hi: "भूमि स्वामी आवश्यक",
            mr: "जमीन मालकी आवश्यक",
          },
          citationId: baseSource.id,
        },
        {
          id: "r-bank",
          field: "bankStatus",
          operator: "EQ",
          value: ["YES_AADHAAR_SEEDED"],
          severity: "SOFT",
          label: {
            en: "Aadhaar-seeded bank account",
            hi: "आधार सीडेड बैंक खाता",
            mr: "आधार संलग्न बँक खाते",
          },
          fixHint: {
            en: "Seed Aadhaar at bank",
            hi: "बैंक में आधार लिंक करें",
            mr: "बँकेत आधार लिंक करा",
          },
          citationId: baseSource.id,
        },
        {
          id: "r-income",
          field: "incomeBand",
          operator: "NOT_IN",
          value: ["ABOVE_5L"],
          severity: "SOFT",
          label: {
            en: "Non-high-income household",
            hi: "उच्च आय नहीं",
            mr: "उच्च उत्पन्न नसावे",
          },
          citationId: baseSource.id,
        },
      ],
      benefitFormula: {
        id: "bf-1",
        type: "FIXED_ANNUAL",
        description: {
          en: "Fixed ₹6,000/yr",
          hi: "₹6,000/वर्ष",
          mr: "₹६,०००/वर्ष",
        },
        formulaText: "₹2,000 x 3 installments",
        fixedAmountInr: 6000,
        cashflowNote: {
          en: "Direct DBT",
          hi: "सीधा डीबीटी",
          mr: "थेट डीबीटी",
        },
        rateDate: "2026-11-20",
        sourceRef: "GOI-2026-01",
      },
      benefitsBreakdown: [],
      documents: [],
      applicationSteps: [],
      faqs: [],
      versions: [
        {
          versionNo: "v1.0",
          effectiveFrom: "2026-11-20",
          changeNote: {
            en: "Initial verified release",
            hi: "प्रारंभिक",
            mr: "प्रारंभिक",
          },
          createdBy: "steward_asha",
          reviewedBy: "reviewer_vikram",
          approvedAt: "2026-11-20T00:00:00.000Z",
        },
      ],
      tags: ["kisan samman", "income"],
    },
    {
      id: "sch-verified-mh-drip",
      slug: "mh-drip-irrigation-subsidy-test",
      officialCode: "MAHADBT-DRIP",
      name: {
        en: "Maharashtra Micro Irrigation Subsidy",
        hi: "महाराष्ट्र सूक्ष्म सिंचाई अनुदान",
        mr: "महाराष्ट्र सूक्ष्म सिंचन अनुदान",
      },
      shortBenefit: {
        en: "Up to 80% subsidy on drip irrigation",
        hi: "ड्रिप सिंचाई पर 80% तक अनुदान",
        mr: "ठिबक सिंचनावर ८०% पर्यंत अनुदान",
      },
      summary30Sec: {
        en: "Drip and sprinkler subsidy for Maharashtra farmers.",
        hi: "महाराष्ट्र के किसानों के लिए ड्रिप अनुदान।",
        mr: "महाराष्ट्रातील शेतकऱ्यांसाठी ठिबक सिंचन अनुदान.",
      },
      whoIsItFor: {
        en: "Maharashtra landholders",
        hi: "महाराष्ट्र के किसान",
        mr: "महाराष्ट्रातील शेतकरी",
      },
      level: "STATE",
      stateCode: "MH",
      districtCodes: ["MH-PUN", "MH-NSK"],
      department: {
        en: "Dept of Agriculture, Maharashtra",
        hi: "कृषि विभाग, महाराष्ट्र",
        mr: "कृषी विभाग, महाराष्ट्र",
      },
      sectors: ["irrigation"],
      benefitType: "SUBSIDY",
      targetFarmerTypes: ["MARGINAL", "SMALL", "MEDIUM_LARGE"],
      status: "OPEN",
      deadline: "2026-12-31",
      maxBenefitInr: 75000,
      officialPortalUrl: "https://mahadbt.maharashtra.gov.in",
      officialDomain: "mahadbt.maharashtra.gov.in",
      trust: {
        class: "VERIFIED",
        verificationState: "VERIFIED",
        verifiedAt: "2026-11-22T00:00:00.000Z",
        expiresAt: futureExpiry,
        schemeVersion: "v2.1",
        sources: [
          {
            ...baseSource,
            id: "22222222-2222-4222-8222-222222222222",
            url: "https://mahadbt.maharashtra.gov.in",
          },
        ],
      },
      createdBy: "steward_asha",
      reviewedBy: "reviewer_vikram",
      rules: [
        {
          id: "r-mh-state",
          field: "stateCode",
          operator: "EQ",
          value: ["MH"],
          severity: "HARD",
          label: {
            en: "Maharashtra farm",
            hi: "महाराष्ट्र का खेत",
            mr: "महाराष्ट्रातील शेती",
          },
          citationId: "22222222-2222-4222-8222-222222222222",
        },
        {
          id: "r-mh-act",
          field: "activities",
          operator: "INCLUDES_ANY",
          value: ["horticulture", "crops"],
          severity: "HARD",
          label: {
            en: "Crop or horticulture activity",
            hi: "फसल या बागवानी",
            mr: "पीक किंवा फलोत्पादन",
          },
          citationId: "22222222-2222-4222-8222-222222222222",
        },
      ],
      benefitsBreakdown: [],
      documents: [],
      applicationSteps: [],
      faqs: [],
      versions: [],
      tags: ["drip", "irrigation", "mahadbt"],
    },
    {
      id: "sch-verified-closed",
      slug: "closed-relief-scheme-test",
      officialCode: "RELIEF-2025",
      name: {
        en: "Closed Kharif Relief",
        hi: "बंद खरीफ राहत",
        mr: "बंद खरीप मदत",
      },
      shortBenefit: {
        en: "₹10,000 relief",
        hi: "₹10,000 राहत",
        mr: "₹१०,००० मदत",
      },
      summary30Sec: { en: "Closed cycle", hi: "बंद", mr: "बंद" },
      whoIsItFor: { en: "All", hi: "सभी", mr: "सर्व" },
      level: "CENTRAL",
      department: { en: "MoA", hi: "MoA", mr: "MoA" },
      sectors: ["disaster-relief"],
      benefitType: "DIRECT_CASH",
      targetFarmerTypes: ["MARGINAL"],
      status: "CLOSED",
      deadline: "2026-12-15",
      maxBenefitInr: 10000,
      officialPortalUrl: "https://agricoop.gov.in",
      officialDomain: "agricoop.gov.in",
      trust: {
        class: "VERIFIED",
        verificationState: "VERIFIED",
        verifiedAt: "2026-11-18T00:00:00.000Z",
        expiresAt: futureExpiry,
        schemeVersion: "v1.0",
        sources: [baseSource],
      },
      createdBy: "steward_asha",
      reviewedBy: "reviewer_vikram",
      rules: [
        {
          id: "r-closed",
          field: "tenure",
          operator: "IN",
          value: ["OWNER"],
          severity: "HARD",
          label: { en: "Owner", hi: "स्वामी", mr: "मालक" },
          citationId: baseSource.id,
        },
      ],
      benefitsBreakdown: [],
      documents: [],
      applicationSteps: [],
      faqs: [],
      versions: [],
      tags: ["relief"],
    },
    // Non-visible schemes that MUST NEVER leak through public endpoints:
    {
      id: "sch-expired",
      slug: "expired-verified-scheme",
      officialCode: "EXPIRED-01",
      name: { en: "Expired Scheme", hi: "Expired", mr: "Expired" },
      shortBenefit: { en: "Expired", hi: "Expired", mr: "Expired" },
      summary30Sec: { en: "Expired", hi: "Expired", mr: "Expired" },
      whoIsItFor: { en: "All", hi: "All", mr: "All" },
      level: "CENTRAL",
      department: { en: "MoA", hi: "MoA", mr: "MoA" },
      sectors: ["income-support"],
      benefitType: "SUBSIDY",
      targetFarmerTypes: ["SMALL"],
      status: "OPEN",
      maxBenefitInr: 20000,
      officialPortalUrl: "https://agricoop.gov.in",
      officialDomain: "agricoop.gov.in",
      trust: {
        class: "VERIFIED",
        verificationState: "VERIFIED",
        verifiedAt: "2026-08-01T00:00:00.000Z",
        expiresAt: pastExpiry,
        schemeVersion: "v1.0",
        sources: [baseSource],
      },
      createdBy: "steward_asha",
      reviewedBy: "reviewer_vikram",
      rules: [],
      benefitsBreakdown: [],
      documents: [],
      applicationSteps: [],
      faqs: [],
      versions: [],
      tags: ["expired"],
    },
    {
      id: "sch-unverified",
      slug: "unverified-draft-scheme",
      officialCode: "DRAFT-01",
      name: { en: "Unverified Draft Scheme", hi: "Draft", mr: "Draft" },
      shortBenefit: { en: "Draft", hi: "Draft", mr: "Draft" },
      summary30Sec: { en: "Draft", hi: "Draft", mr: "Draft" },
      whoIsItFor: { en: "All", hi: "All", mr: "All" },
      level: "CENTRAL",
      department: { en: "MoA", hi: "MoA", mr: "MoA" },
      sectors: ["credit-finance"],
      benefitType: "CREDIT_SUBVENTION",
      targetFarmerTypes: ["SMALL"],
      status: "UPCOMING",
      maxBenefitInr: 50000,
      officialPortalUrl: "https://agricoop.gov.in",
      officialDomain: "agricoop.gov.in",
      trust: {
        class: "PRELIMINARY",
        verificationState: "UNVERIFIED",
        schemeVersion: "v0.1",
        sources: [baseSource],
      },
      createdBy: "steward_asha",
      rules: [],
      benefitsBreakdown: [],
      documents: [],
      applicationSteps: [],
      faqs: [],
      versions: [],
      tags: ["draft"],
    },
    {
      id: "sch-stale",
      slug: "stale-scheme-test",
      officialCode: "STALE-01",
      name: { en: "Stale Scheme", hi: "Stale", mr: "Stale" },
      shortBenefit: { en: "Stale", hi: "Stale", mr: "Stale" },
      summary30Sec: { en: "Stale", hi: "Stale", mr: "Stale" },
      whoIsItFor: { en: "All", hi: "All", mr: "All" },
      level: "CENTRAL",
      department: { en: "MoA", hi: "MoA", mr: "MoA" },
      sectors: ["crop-insurance"],
      benefitType: "INSURANCE",
      targetFarmerTypes: ["SMALL"],
      status: "ONGOING",
      maxBenefitInr: 30000,
      officialPortalUrl: "https://agricoop.gov.in",
      officialDomain: "agricoop.gov.in",
      trust: {
        class: "PRELIMINARY",
        verificationState: "STALE",
        verifiedAt: "2026-06-01T00:00:00.000Z",
        expiresAt: futureExpiry,
        schemeVersion: "v1.0",
        sources: [baseSource],
      },
      createdBy: "steward_asha",
      reviewedBy: "reviewer_vikram",
      rules: [],
      benefitsBreakdown: [],
      documents: [],
      applicationSteps: [],
      faqs: [],
      versions: [],
      tags: ["stale"],
    },
  ];
}

export function createTestStates(): StateUTInfo[] {
  return [
    {
      code: "MH",
      name: { en: "Maharashtra", hi: "महाराष्ट्र", mr: "महाराष्ट्र" },
      type: "STATE",
      wave: 1,
      coverageStatus: "CORE_VERIFIED",
      inventoryCount: 10,
      verifiedCount: 1,
      underReviewCount: 2,
      staleCount: 0,
      lastFullReviewDate: "2026-11-22",
      officialPortalUrl: "https://mahadbt.maharashtra.gov.in",
      helplineNumber: "1800-233-4000",
      helplineVerifiedAt: "2026-11-20",
      departmentName: {
        en: "Dept of Agriculture, Maharashtra",
        hi: "कृषि विभाग, महाराष्ट्र",
        mr: "कृषी विभाग, महाराष्ट्र",
      },
      districts: [
        { code: "MH-PUN", name: { en: "Pune", hi: "पुणे", mr: "पुणे" } },
      ],
      offices: [],
    },
    {
      code: "DL",
      name: { en: "Delhi", hi: "दिल्ली", mr: "दिल्ली" },
      type: "UT",
      wave: 3,
      coverageStatus: "NOT_STARTED",
      inventoryCount: 0,
      verifiedCount: 0,
      underReviewCount: 0,
      staleCount: 0,
      lastFullReviewDate: null,
      officialPortalUrl: "https://development.delhi.gov.in",
      helplineNumber: "1800-180-1551",
      helplineVerifiedAt: "2026-11-20",
      departmentName: {
        en: "Development Dept, Delhi",
        hi: "विकास विभाग, दिल्ली",
        mr: "विकास विभाग, दिल्ली",
      },
      districts: [],
      offices: [],
    },
  ];
}

export class InMemoryPublicDataRepository implements PublicDataRepository {
  private readonly schemesList: Scheme[];
  private readonly statesList: StateUTInfo[];
  private readonly health: DatabaseHealthResult;

  constructor(options?: {
    schemes?: Scheme[];
    states?: StateUTInfo[];
    health?: DatabaseHealthResult;
  }) {
    this.schemesList = options?.schemes ?? createTestSchemes();
    this.statesList = options?.states ?? createTestStates();
    this.health = options?.health ?? {
      configured: true,
      connected: true,
      status: "CONNECTED",
      latencyMs: 4,
    };
  }

  async listVerifiedSchemes(now: Date): Promise<PublicSchemeQueryResult> {
    // Intentionally return mixed list to test service-layer strict visibility enforcement,
    // plus track how many DB-hidden rows exist
    const visible = this.schemesList.filter(
      (s) =>
        s.trust.verificationState === "VERIFIED" &&
        Boolean(s.trust.expiresAt) &&
        new Date(s.trust.expiresAt!).getTime() > now.getTime()
    );
    return {
      schemes: this.schemesList,
      unverifiedHiddenCount: this.schemesList.length - visible.length,
    };
  }

  async getVerifiedSchemeBySlug(
    slug: string
  ): Promise<Scheme | null> {
    return this.schemesList.find((s) => s.slug === slug) ?? null;
  }

  async listStatesWithCoverage(): Promise<StateUTInfo[]> {
    return this.statesList;
  }

  async getCoverageOverview(): Promise<CoverageSnapshotQueryResult> {
    return {
      national: {
        centralVerified: 2,
        centralStale: 1,
        centralUnderReview: 0,
        centralUnverified: 1,
        centralExpired: 1,
      },
      states: this.statesList.map((st) => ({
        code: st.code,
        name: st.name,
        type: st.type,
        wave: st.wave,
        coverageStatus: st.coverageStatus,
        inventoryCount: st.inventoryCount,
        verifiedCount: st.verifiedCount,
        underReviewCount: st.underReviewCount,
        staleCount: st.staleCount,
        unverifiedCount: Math.max(
          0,
          st.inventoryCount - st.verifiedCount - st.underReviewCount - st.staleCount
        ),
        lastFullReviewDate: st.lastFullReviewDate,
        officialPortalUrl: st.officialPortalUrl,
      })),
    };
  }

  async checkHealth(): Promise<DatabaseHealthResult> {
    return this.health;
  }
}

export class InMemorySourceManagementRepository
  implements SourceManagementRepository
{
  public sourcesList: SourceRecord[] = [];
  public citationsList: CitationRecord[] = [];
  public changesList: SourceChangeRecord[] = [];
  public versionsList: {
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
  }[] = [];

  private idCounter = 1;

  private nextUuid(): string {
    const suffix = String(this.idCounter++).padStart(12, "0");
    return `aaaaaaaa-aaaa-4aaa-8aaa-${suffix}`;
  }

  async insertSource(input: RegisterSourceInput): Promise<SourceRecord> {
    const row: SourceRecord = {
      id: this.nextUuid(),
      title: input.title,
      publisher: input.publisher,
      kind: input.kind,
      url: input.url,
      docRef: input.docRef ?? null,
      retrievedAt: input.retrievedAt,
      contentHash: input.contentHash ?? null,
      archiveUri: input.archiveUri ?? null,
      createdAt: new Date("2026-12-04T00:00:00.000Z"),
    };
    this.sourcesList.push(row);
    return row;
  }

  async listSources(filters: {
    kind?: SourceKind;
    limit: number;
    offset: number;
  }): Promise<SourceRecord[]> {
    let rows = [...this.sourcesList];
    if (filters.kind) {
      rows = rows.filter((r) => r.kind === filters.kind);
    }
    return rows.slice(filters.offset, filters.offset + filters.limit);
  }

  async findSourceById(sourceId: string): Promise<SourceRecord | null> {
    return this.sourcesList.find((s) => s.id === sourceId) ?? null;
  }

  async insertCitation(input: {
    entityType: CitationEntityType;
    entityId: string;
    sourceId: string;
    locator?: string;
  }): Promise<CitationRecord> {
    const row: CitationRecord = {
      id: this.nextUuid(),
      entityType: input.entityType,
      entityId: input.entityId,
      sourceId: input.sourceId,
      locator: input.locator ?? null,
      createdAt: new Date("2026-12-04T00:00:00.000Z"),
    };
    this.citationsList.push(row);
    return row;
  }

  async listCitations(
    entityType: CitationEntityType,
    entityId: string
  ): Promise<(CitationRecord & { source: SourceRecord })[]> {
    return this.citationsList
      .filter((c) => c.entityType === entityType && c.entityId === entityId)
      .map((c) => ({
        ...c,
        source: this.sourcesList.find((s) => s.id === c.sourceId)!,
      }))
      .filter((c) => Boolean(c.source));
  }

  async insertSourceChange(input: {
    sourceId: string;
    previousHash?: string;
    newHash?: string;
    diffSummary: string;
    diffUri?: string;
  }): Promise<SourceChangeRecord> {
    const row: SourceChangeRecord = {
      id: this.nextUuid(),
      sourceId: input.sourceId,
      detectedAt: new Date("2026-12-04T00:00:00.000Z"),
      previousHash: input.previousHash ?? null,
      newHash: input.newHash ?? null,
      diffSummary: input.diffSummary,
      diffUri: input.diffUri ?? null,
      triageState: "NEW",
      assessedBy: null,
    };
    this.changesList.push(row);
    return row;
  }

  async listSourceChanges(filters: {
    sourceId?: string;
    triageState?: TriageState;
    limit: number;
  }): Promise<SourceChangeRecord[]> {
    let rows = [...this.changesList];
    if (filters.sourceId) {
      rows = rows.filter((r) => r.sourceId === filters.sourceId);
    }
    if (filters.triageState) {
      rows = rows.filter((r) => r.triageState === filters.triageState);
    }
    return rows.slice(0, filters.limit);
  }

  async updateSourceChangeTriage(
    changeId: string,
    input: { triageState: TriageState; assessedBy: string }
  ): Promise<SourceChangeRecord | null> {
    const row = this.changesList.find((c) => c.id === changeId);
    if (!row) return null;
    row.triageState = input.triageState;
    row.assessedBy = input.assessedBy;
    return row;
  }

  async listSchemeVersionsForTracking() {
    return this.versionsList;
  }

  async markExpiredVerifiedVersionsStale(asOf: Date) {
    const transitioned: { versionId: string }[] = [];
    for (const v of this.versionsList) {
      if (
        v.verificationState === "VERIFIED" &&
        v.expiresAt &&
        v.expiresAt.getTime() <= asOf.getTime()
      ) {
        v.verificationState = "STALE";
        transitioned.push({ versionId: v.versionId });
      }
    }
    return transitioned;
  }
}
