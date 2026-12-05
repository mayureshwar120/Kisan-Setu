import assert from "node:assert/strict";
import { eq, sql } from "drizzle-orm";
import { closeDb, getDb, getPool } from "./index";
import {
  departments,
  districts,
  documentTypes,
  schemes,
  sectors,
  sources,
  states,
} from "./schema";
import {
  createNewSchemeVersion,
  createSchemeDraft,
  ImmutableVersionError,
  listPublicVerifiedSchemes,
  reviewSchemeVersion,
  submitVersionForReview,
  transitionPublishedVersionStatus,
  TwoPersonRuleError,
  updateDraftVersionContent,
} from "@/services/schemes/schemeService";
import { registerSource } from "@/services/sources/sourceService";

async function expectThrows(
  fn: () => Promise<unknown>,
  label: string,
  checkErr?: (err: unknown) => boolean
) {
  let threw = false;
  try {
    await fn();
  } catch (err) {
    threw = true;
    if (checkErr && !checkErr(err)) {
      throw new Error(`Unexpected error for [${label}]: ${String(err)}`);
    }
  }
  assert.equal(threw, true, `Expected error for [${label}] but succeeded`);
  console.log(`  PASS: ${label}`);
}

async function main() {
  const pool = getPool();
  const db = getDb();

  console.log("1. Verifying PostgreSQL connection...");
  const ping = await pool.query("SELECT version()");
  console.log("  PASS: Connected ->", ping.rows[0].version.split(",")[0]);

  console.log("2. Verifying all 21 core tables exist...");
  const tableRows = await pool.query<{ tablename: string }>(
    "SELECT tablename FROM pg_tables WHERE schemaname = 'public'"
  );
  const tableSet = new Set(tableRows.rows.map((r) => r.tablename));
  const expectedTables = [
    "states",
    "districts",
    "departments",
    "sectors",
    "document_types",
    "schemes",
    "scheme_sectors",
    "scheme_versions",
    "scheme_translations",
    "scheme_geographies",
    "eligibility_rules",
    "rule_test_cases",
    "benefit_formulas",
    "document_requirements",
    "application_steps",
    "official_links",
    "faqs",
    "sources",
    "citations",
    "source_changes",
    "coverage_snapshots",
  ];
  for (const tbl of expectedTables) {
    assert.ok(tableSet.has(tbl), `Missing table: ${tbl}`);
  }
  console.log(`  PASS: All ${expectedTables.length} tables present`);

  console.log("3. Verifying seeded reference data (and 0 fake schemes)...");
  const stateRows = await db.select().from(states);
  const districtRows = await db.select().from(districts);
  const deptRows = await db.select().from(departments);
  const sectorRows = await db.select().from(sectors);
  const docRows = await db.select().from(documentTypes);
  const existingSchemes = await db.select().from(schemes);

  assert.equal(stateRows.length, 36, "Expected 28 states + 8 UTs = 36");
  assert.ok(districtRows.length >= 10, "Expected reliable MH districts");
  assert.ok(deptRows.length >= 8, "Expected agriculture & allied departments");
  assert.ok(sectorRows.length >= 12, "Expected agriculture sectors");
  assert.ok(docRows.length >= 8, "Expected standard document types");
  assert.equal(existingSchemes.length, 0, "Expected 0 fake schemes in DB");
  console.log(
    `  PASS: States=${stateRows.length}, Districts=${districtRows.length}, Depts=${deptRows.length}, Sectors=${sectorRows.length}, Docs=${docRows.length}, Schemes=${existingSchemes.length}`
  );

  console.log("4. Verifying Foreign Key & Unique Constraints...");
  await expectThrows(
    () =>
      db.insert(districts).values({
        code: "XX-BAD",
        lgdCode: "999999",
        stateCode: "XX",
        nameEn: "Invalid",
        nameHi: "Invalid",
        nameMr: "Invalid",
      }),
    "Foreign key blocks district with nonexistent state_code"
  );

  await expectThrows(
    () =>
      db.insert(states).values({
        code: "MH",
        lgdCode: "27",
        nameEn: "Duplicate MH",
        nameHi: "Duplicate",
        nameMr: "Duplicate",
        type: "STATE",
        officialPortalUrl: "https://mahadbt.maharashtra.gov.in",
        helplineNumber: "1800",
      }),
    "Unique constraint blocks duplicate state primary key"
  );

  console.log("5. Verifying Scheme Versioning, Trust States, Two-Person Rule & Immutability...");
  const testSource = await registerSource({
    title: "Test Verification Fixture Source",
    publisher: "Test Verification",
    kind: "CIRCULAR",
    url: "https://agricoop.gov.in",
    docRef: "TEST-STAGE1-001",
    retrievedAt: new Date(),
  });

  let createdSchemeId: string | null = null;
  try {
    const { scheme, version: v1 } = await createSchemeDraft({
      slug: "__stage1_verification_test__",
      officialCode: "TEST-01",
      level: "STATE",
      stateCode: "MH",
      departmentId: deptRows[0]!.id,
      sectorIds: [sectorRows[0]!.id],
      benefitType: "SUBSIDY",
      primarySourceId: testSource.id,
      createdBy: "steward_asha",
      effectiveFrom: "2026-12-04",
      changeNote: {
        en: "Initial stage 1 test draft",
        hi: "प्रारंभिक परीक्षण",
        mr: "प्राथमिक चाचणी",
      },
      translationEn: {
        title: "Stage 1 Verification Fixture",
        shortBenefit: "Test fixture only",
        summary30Sec: "Test fixture",
        whoIsItFor: "Automated test only",
      },
    });
    createdSchemeId = scheme.id;
    assert.equal(v1.verificationState, "UNVERIFIED");

    // Unique slug check
    await expectThrows(
      () =>
        createSchemeDraft({
          slug: "__stage1_verification_test__",
          level: "CENTRAL",
          departmentId: deptRows[0]!.id,
          benefitType: "DIRECT_CASH",
          primarySourceId: testSource.id,
          createdBy: "steward_asha",
          effectiveFrom: "2026-12-04",
          changeNote: { en: "dup", hi: "dup", mr: "dup" },
          translationEn: {
            title: "Dup",
            shortBenefit: "Dup",
            summary30Sec: "Dup",
            whoIsItFor: "Dup",
          },
        }),
      "Unique constraint blocks duplicate scheme slug"
    );

    // Unverified scheme must NOT appear in public verified list
    const publicBefore = await listPublicVerifiedSchemes();
    assert.equal(
      publicBefore.some((r) => r.schemes.id === scheme.id),
      false,
      "Unverified scheme must never appear as verified"
    );
    console.log("  PASS: Unverified scheme excluded from verified query");

    // Transition to UNDER_REVIEW
    const underReview = await submitVersionForReview(v1.id);
    assert.equal(underReview.verificationState, "UNDER_REVIEW");
    console.log("  PASS: Draft moved to UNDER_REVIEW");

    // Two-person rule in service
    await expectThrows(
      () =>
        reviewSchemeVersion({
          versionId: v1.id,
          reviewerId: "steward_asha",
          decision: "APPROVE",
        }),
      "Service blocks creator from approving own scheme (Two-Person Rule)",
      (err) => err instanceof TwoPersonRuleError
    );

    // Two-person rule in raw PostgreSQL CHECK constraint
    await expectThrows(
      () =>
        db.execute(
          sql`UPDATE scheme_versions SET reviewed_by = 'steward_asha', verification_state = 'VERIFIED', verified_at = NOW(), expires_at = NOW() + INTERVAL '90 days' WHERE id = ${v1.id}`
        ),
      "PostgreSQL CHECK constraint blocks self-approval at DB level"
    );

    // Independent second reviewer approves
    const verifiedV1 = await reviewSchemeVersion({
      versionId: v1.id,
      reviewerId: "reviewer_vikram",
      decision: "APPROVE",
      expiresInDays: 30,
    });
    assert.equal(verifiedV1.verificationState, "VERIFIED");
    assert.equal(verifiedV1.isImmutable, true);
    console.log("  PASS: Independent reviewer approved v1.0 as VERIFIED & immutable");

    // Public verified query now includes it
    const publicAfter = await listPublicVerifiedSchemes();
    assert.equal(
      publicAfter.some((r) => r.schemes.id === scheme.id),
      true
    );
    console.log("  PASS: Verified scheme appears in public verified query");

    // Immutability check in service
    await expectThrows(
      () =>
        updateDraftVersionContent({
          versionId: v1.id,
          content: { tampered: true },
        }),
      "Service blocks mutating published immutable version",
      (err) => err instanceof ImmutableVersionError
    );

    // Immutability check in PostgreSQL trigger
    await expectThrows(
      () =>
        db.execute(
          sql`UPDATE scheme_versions SET content = '{"tampered": true}'::jsonb WHERE id = ${v1.id}`
        ),
      "PostgreSQL trigger blocks direct SQL edit on published version content"
    );

    // Creating a new version v2.0 works cleanly
    const v2 = await createNewSchemeVersion({
      schemeId: scheme.id,
      versionNo: "v2.0",
      previousVersionId: v1.id,
      effectiveFrom: "2026-12-05",
      changeNote: {
        en: "Updated rate ceiling",
        hi: "दर अद्यतन",
        mr: "दर सुधारित",
      },
      primarySourceId: testSource.id,
      createdBy: "steward_asha",
      content: { ceiling: 50000 },
    });
    assert.equal(v2.verificationState, "UNVERIFIED");
    console.log("  PASS: Created new draft v2.0 without modifying immutable v1.0");

    // Transition published version to STALE (allowed metadata transition)
    const staleV1 = await transitionPublishedVersionStatus(v1.id, "STALE");
    assert.equal(staleV1.verificationState, "STALE");
    console.log("  PASS: Published version transitioned cleanly to STALE");
  } finally {
    // Cleanup temporary test fixtures
    if (createdSchemeId) {
      await db.delete(schemes).where(eq(schemes.id, createdSchemeId));
    }
    await db
      .delete(sources)
      .where(eq(sources.id, testSource.id));
    console.log("  Cleaned up temporary test fixture rows.");
  }

  console.log("\nALL STAGE 1 DATABASE CHECKS PASSED!");
}

main()
  .then(async () => {
    await closeDb();
    process.exit(0);
  })
  .catch(async (err) => {
    console.error("Stage 1 verification failed:", err);
    await closeDb();
    process.exit(1);
  });
