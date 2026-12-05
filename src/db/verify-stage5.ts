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
  users,
} from "./schema";
import {
  createSchemeDraft,
  ImmutableVersionError,
  listPublicVerifiedSchemes,
  reviewSchemeVersion,
  submitVersionForReview,
  TwoPersonRuleError,
} from "@/services/schemes/schemeService";
import { registerSource } from "@/services/sources/sourceService";
import { DrizzleAuthRepository } from "@/services/auth/authRepository";
import {
  requestOtpChallenge,
  verifyOtpAndAuthenticate,
} from "@/services/auth/authService";
import {
  createReminderForUser,
  createTrackedApplicationForUser,
  getAuthenticatedUserData,
  recordEligibilityHistoryForUser,
  recordRecentlyViewedForUser,
  toggleSavedSchemeForUser,
  updatePreferencesForUser,
} from "@/services/auth/userDataService";

const EXPECTED_TABLES = [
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
  "sync_runs",
  "external_scheme_records",
  "import_audit_items",
  "users",
  "auth_identities",
  "otp_challenges",
  "auth_rate_limits",
  "user_sessions",
  "user_profiles",
  "saved_schemes",
  "recently_viewed_schemes",
  "eligibility_history",
  "tracked_applications",
  "user_reminders",
] as const;

const EXPECTED_ENUMS = [
  "state_type",
  "coverage_status",
  "scheme_level",
  "scheme_status",
  "verification_state",
  "translation_review_state",
  "benefit_type",
  "rule_severity",
  "document_requirement_type",
  "application_track",
  "source_kind",
  "link_health",
  "triage_state",
  "citation_entity_type",
  "external_source_system",
  "sync_run_status",
  "import_action",
  "auth_provider",
  "otp_channel",
  "otp_purpose",
] as const;

const EXPECTED_UNIQUE_INDEXES = [
  "states_lgd_code_uq",
  "districts_code_uq",
  "districts_lgd_code_uq",
  "departments_slug_uq",
  "sectors_slug_uq",
  "document_types_slug_uq",
  "official_links_url_uq",
  "coverage_snapshots_date_state_uq",
  "schemes_slug_uq",
  "scheme_versions_scheme_ver_uq",
  "scheme_translations_ver_lang_uq",
  "scheme_geographies_scope_uq",
  "benefit_formulas_version_uq",
  "document_requirements_ver_doc_uq",
  "application_steps_ver_track_pos_uq",
  "external_scheme_records_sys_ext_uq",
  "users_email_uq",
  "users_phone_e164_uq",
  "auth_identities_provider_sub_uq",
  "auth_identities_user_provider_uq",
  "auth_rate_limits_bucket_uq",
  "user_sessions_token_hash_uq",
  "saved_schemes_user_scheme_uq",
  "recently_viewed_user_scheme_uq",
] as const;

async function main() {
  const pool = getPool();
  const db = getDb();

  console.log("1. Checking PostgreSQL connectivity...");
  const ping = await pool.query<{ version: string }>("SELECT version()");
  console.log("   OK:", ping.rows[0]?.version.split(",")[0]);

  console.log("2. Checking all 35 tables...");
  const tableRows = await pool.query<{ tablename: string }>(
    "SELECT tablename FROM pg_tables WHERE schemaname = 'public'"
  );
  const tableSet = new Set(tableRows.rows.map((r) => r.tablename));
  for (const tbl of EXPECTED_TABLES) {
    assert.ok(tableSet.has(tbl), `Missing required table: ${tbl}`);
  }
  console.log(`   OK: All ${EXPECTED_TABLES.length} tables verified.`);

  console.log("3. Checking all 20 PostgreSQL enums...");
  const enumRows = await pool.query<{ typname: string }>(
    "SELECT typname FROM pg_type t JOIN pg_namespace n ON n.oid = t.typnamespace WHERE n.nspname = 'public' AND t.typtype = 'e'"
  );
  const enumSet = new Set(enumRows.rows.map((r) => r.typname));
  for (const enumName of EXPECTED_ENUMS) {
    assert.ok(enumSet.has(enumName), `Missing required enum: ${enumName}`);
  }
  console.log(`   OK: All ${EXPECTED_ENUMS.length} enums verified.`);

  console.log("4. Checking foreign keys and unique indexes...");
  const fkRows = await pool.query<{ constraint_name: string }>(
    "SELECT constraint_name FROM information_schema.table_constraints WHERE constraint_schema = 'public' AND constraint_type = 'FOREIGN KEY'"
  );
  assert.ok(
    fkRows.rows.length >= 30,
    `Expected >= 30 foreign key constraints, found ${fkRows.rows.length}`
  );

  const idxRows = await pool.query<{ indexname: string }>(
    "SELECT indexname FROM pg_indexes WHERE schemaname = 'public'"
  );
  const idxSet = new Set(idxRows.rows.map((r) => r.indexname));
  for (const idx of EXPECTED_UNIQUE_INDEXES) {
    assert.ok(idxSet.has(idx), `Missing required unique index: ${idx}`);
  }
  console.log(
    `   OK: ${fkRows.rows.length} foreign keys and ${EXPECTED_UNIQUE_INDEXES.length} unique indexes verified.`
  );

  console.log("5. Checking immutability trigger on scheme_versions...");
  const trigRows = await pool.query<{ tgname: string }>(
    "SELECT tgname FROM pg_trigger t JOIN pg_class c ON c.oid = t.tgrelid WHERE c.relname = 'scheme_versions' AND NOT t.tgisinternal"
  );
  assert.ok(
    trigRows.rows.some((r) => r.tgname === "trg_prevent_immutable_scheme_version_edit"),
    "Missing trigger trg_prevent_immutable_scheme_version_edit"
  );
  console.log("   OK: Immutability trigger verified.");

  console.log("6. Checking reference data...");
  const [stRows, distRows, deptRows, secRows, docRows] = await Promise.all([
    db.select().from(states),
    db.select().from(districts),
    db.select().from(departments),
    db.select().from(sectors),
    db.select().from(documentTypes),
  ]);
  assert.equal(stRows.length, 36, "Expected 28 states + 8 UTs = 36");
  assert.ok(distRows.length >= 10, "Expected seeded MH districts");
  assert.ok(deptRows.length >= 8, "Expected seeded departments");
  assert.ok(secRows.length >= 12, "Expected seeded sectors");
  assert.ok(docRows.length >= 8, "Expected seeded document types");
  console.log(
    `   OK: States=${stRows.length}, Districts=${distRows.length}, Depts=${deptRows.length}, Sectors=${secRows.length}, Docs=${docRows.length}`
  );

  console.log("7. Verifying Auth & User Data Persistence roundtrip...");
  const authRepo = new DrizzleAuthRepository();
  let capturedOtp = "";
  const testEmail = `stage5-verify-${Date.now()}@example.com`;
  let createdUserId: string | null = null;

  try {
    await requestOtpChallenge(
      {
        channel: "EMAIL",
        email: testEmail,
        ipAddress: "127.0.0.1",
      },
      {
        repo: authRepo,
        emailProvider: {
          name: "verify-spy",
          mode: "LIVE",
          async sendOtp(p) {
            capturedOtp = p.otp;
            return { provider: "verify-spy", mode: "LIVE", messageId: "v-1" };
          },
        },
        sessionSecret: "stage5-verification-secret-at-least-32-chars",
      }
    );

    const authResult = await verifyOtpAndAuthenticate(
      {
        channel: "EMAIL",
        email: testEmail,
        otp: capturedOtp,
        ipAddress: "127.0.0.1",
        userAgent: "stage5-verifier",
      },
      {
        repo: authRepo,
        sessionSecret: "stage5-verification-secret-at-least-32-chars",
      }
    );
    createdUserId = authResult.user.id;
    assert.equal(authResult.user.role, "FARMER");

    await toggleSavedSchemeForUser(
      createdUserId,
      { schemeId: "sch-verify-1", schemeSlug: "verify-scheme" },
      { repo: authRepo }
    );
    await recordRecentlyViewedForUser(
      createdUserId,
      {
        schemeId: "sch-verify-1",
        schemeSlug: "verify-scheme",
        schemeName: { en: "Verify Scheme", hi: "Verify", mr: "Verify" },
      },
      { repo: authRepo }
    );
    await recordEligibilityHistoryForUser(
      createdUserId,
      {
        profileSnapshot: { stateCode: "MH", activities: ["FOOD_GRAINS"] },
        rulesetVersion: "v1.0",
        summaryCounts: { LIKELY: 1 },
        matchedSchemeSlugs: ["verify-scheme"],
      },
      { repo: authRepo }
    );
    await createTrackedApplicationForUser(
      createdUserId,
      {
        schemeId: "sch-verify-1",
        schemeSlug: "verify-scheme",
        schemeName: { en: "Verify Scheme", hi: "Verify", mr: "Verify" },
        stage: "APPLIED",
        nextAction: "Check status",
      },
      { repo: authRepo }
    );
    await createReminderForUser(
      createdUserId,
      {
        title: "Verify reminder",
        dueDate: "2026-12-30",
        type: "DOCUMENT",
        channel: "IN_APP",
        completed: false,
      },
      { repo: authRepo }
    );
    await updatePreferencesForUser(
      createdUserId,
      { locale: "hi", outdoorMode: true },
      { repo: authRepo }
    );

    const synced = await getAuthenticatedUserData(createdUserId, {
      repo: authRepo,
    });
    assert.deepEqual(synced.savedSchemeIds, ["sch-verify-1"]);
    assert.equal(synced.recentlyViewed.length, 1);
    assert.equal(synced.eligibilityHistory.length, 1);
    assert.equal(synced.applications.length, 1);
    assert.equal(synced.reminders.length, 1);
    assert.equal(synced.locale, "hi");
    assert.equal(synced.outdoorMode, true);
    console.log("   OK: Auth + User Data persistence verified.");
  } finally {
    if (createdUserId) {
      await db.delete(users).where(eq(users.id, createdUserId));
    }
  }

  console.log("8. Verifying Scheme Two-Person Rule & Immutability...");
  const src = await registerSource({
    title: "Stage 5 Verify Source",
    publisher: "GoI",
    kind: "CIRCULAR",
    url: "https://agricoop.gov.in",
    retrievedAt: new Date(),
  });
  let createdSchemeId: string | null = null;
  try {
    const { scheme, version } = await createSchemeDraft({
      slug: `__stage5_verify_${Date.now()}__`,
      level: "CENTRAL",
      departmentId: deptRows[0]!.id,
      benefitType: "SUBSIDY",
      primarySourceId: src.id,
      createdBy: "steward_stage5",
      effectiveFrom: "2026-12-05",
      changeNote: { en: "Init", hi: "Init", mr: "Init" },
      translationEn: {
        title: "Stage 5 Verify",
        shortBenefit: "Verify",
        summary30Sec: "Verify",
        whoIsItFor: "Verify",
      },
    });
    createdSchemeId = scheme.id;
    await submitVersionForReview(version.id);

    await assert.rejects(
      () =>
        reviewSchemeVersion({
          versionId: version.id,
          reviewerId: "steward_stage5",
          decision: "APPROVE",
        }),
      (err) => err instanceof TwoPersonRuleError
    );

    const verified = await reviewSchemeVersion({
      versionId: version.id,
      reviewerId: "reviewer_stage5",
      decision: "APPROVE",
      expiresInDays: 30,
    });
    assert.equal(verified.isImmutable, true);

    const pub = await listPublicVerifiedSchemes();
    assert.equal(
      pub.some((r) => r.schemes.id === scheme.id),
      true
    );

    await assert.rejects(
      () =>
        reviewSchemeVersion({
          versionId: version.id,
          reviewerId: "reviewer_stage5",
          decision: "RETURN",
        }),
      (err) => err instanceof ImmutableVersionError
    );

    await assert.rejects(() =>
      db.execute(
        sql`UPDATE scheme_versions SET rejection_reason = 'tampered' WHERE id = ${version.id}`
      )
    );
    console.log("   OK: Two-person rule and PostgreSQL immutability trigger verified.");
  } finally {
    if (createdSchemeId) {
      await db.delete(schemes).where(eq(schemes.id, createdSchemeId));
    }
    await db.delete(sources).where(eq(sources.id, src.id));
  }

  console.log("\nALL STAGE 5 POSTGRESQL CHECKS PASSED.");
}

main()
  .then(async () => {
    await closeDb();
    process.exit(0);
  })
  .catch(async (err) => {
    console.error("Stage 5 verification failed:", err);
    await closeDb();
    process.exit(1);
  });
