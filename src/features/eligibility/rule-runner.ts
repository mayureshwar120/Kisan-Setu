import type {
  EligibilityOutcome,
  EligibilityRule,
  FarmerWizardProfile,
  RuleEvaluationItem,
  RuleField,
  Scheme,
  SchemeEligibilityResult,
} from "@/types/domain";
import { computeSchemeBenefitEstimate } from "@/features/benefits/estimator";

export const RULESET_VERSION = "2026.11.24-p1";

const FIELD_WHY_IT_MATTERS: Record<RuleField, string> = {
  stateCode: "Determines which State and Central schemes apply to your farm.",
  districtCode: "Some subsidies or insurance notifications apply to specific districts.",
  farmerType: "Many subsidies have higher rates for Small, Marginal, or Women farmers.",
  tenure: "Land-linked schemes check whether land is in your name, family name, or leased.",
  landRange: "Schemes often cap support by acres/hectares.",
  activities: "Matches crop-specific, irrigation, or livestock/dairy schemes.",
  socialCategory: "Optional: checks whether SC/ST higher subsidy tiers apply.",
  gender: "Optional: checks women-farmer priority or SHG provisions.",
  ageBand: "Credit and pension schemes require minimum or maximum age limits.",
  bankStatus: "DBT schemes pay only into Aadhaar-seeded bank accounts.",
  incomeBand: "Optional: checks income-tax or high-income exclusions.",
};

function getProfileFieldValue(
  profile: FarmerWizardProfile,
  field: RuleField
): string | string[] | undefined {
  switch (field) {
    case "stateCode":
      return profile.stateCode;
    case "districtCode":
      return profile.districtCode;
    case "farmerType":
      return profile.farmerType;
    case "tenure":
      return profile.tenure;
    case "landRange":
      return profile.landRange;
    case "activities":
      return profile.activities?.length ? profile.activities : undefined;
    case "socialCategory":
      return profile.socialCategory && profile.socialCategory !== "PREFER_NOT_TO_SAY"
        ? profile.socialCategory
        : undefined;
    case "gender":
      return profile.gender && profile.gender !== "PREFER_NOT_TO_SAY"
        ? profile.gender
        : undefined;
    case "ageBand":
      return profile.ageBand;
    case "bankStatus":
      return profile.bankStatus && profile.bankStatus !== "UNSURE"
        ? profile.bankStatus
        : undefined;
    case "incomeBand":
      return profile.incomeBand && profile.incomeBand !== "PREFER_NOT_TO_SAY"
        ? profile.incomeBand
        : undefined;
    default:
      return undefined;
  }
}

function evaluateSingleRule(
  rule: EligibilityRule,
  profile: FarmerWizardProfile
): "PASSED" | "FAILED" | "UNKNOWN" {
  const input = getProfileFieldValue(profile, rule.field);
  if (input === undefined || (Array.isArray(input) && input.length === 0)) {
    return "UNKNOWN";
  }

  if (rule.operator === "INCLUDES_ANY") {
    const arr = Array.isArray(input) ? input : [input];
    return arr.some((item) => rule.value.includes(item)) ? "PASSED" : "FAILED";
  }

  const scalar = Array.isArray(input) ? input[0] : input;
  if (!scalar) return "UNKNOWN";

  switch (rule.operator) {
    case "EQ":
    case "IN":
      return rule.value.includes(scalar) ? "PASSED" : "FAILED";
    case "NEQ":
    case "NOT_IN":
      return !rule.value.includes(scalar) ? "PASSED" : "FAILED";
    default:
      return "UNKNOWN";
  }
}

export function evaluateSchemeForProfile(
  scheme: Scheme,
  profile: FarmerWizardProfile
): SchemeEligibilityResult {
  // PRD Contract Rule: Never evaluate UNVERIFIED / UNDER_REVIEW / WITHDRAWN schemes
  const reasons: RuleEvaluationItem[] = [];
  const missingMap = new Map<RuleField, string>();

  for (const rule of scheme.rules) {
    const status = evaluateSingleRule(rule, profile);
    reasons.push({
      ruleId: rule.id,
      status,
      severity: rule.severity,
      label: rule.label,
      fixHint: rule.fixHint,
    });
    if (status === "UNKNOWN" && !missingMap.has(rule.field)) {
      missingMap.set(rule.field, FIELD_WHY_IT_MATTERS[rule.field]);
    }
  }

  // Also check state applicability for STATE-level schemes if not already a rule
  if (
    scheme.level === "STATE" &&
    scheme.stateCode &&
    profile.stateCode &&
    profile.stateCode !== scheme.stateCode &&
    !scheme.rules.some((r) => r.field === "stateCode")
  ) {
    reasons.push({
      ruleId: `${scheme.id}-state-auto`,
      status: "FAILED",
      severity: "HARD",
      label: {
        en: `Scheme is restricted to ${scheme.stateCode}`,
        hi: `यह योजना केवल ${scheme.stateCode} राज्य के लिए है`,
        mr: `ही योजना फक्त ${scheme.stateCode} राज्यासाठी मर्यादित आहे`,
      },
    });
  }

  const hardFails = reasons.filter((r) => r.status === "FAILED" && r.severity === "HARD");
  const softFails = reasons.filter((r) => r.status === "FAILED" && r.severity === "SOFT");
  const unknowns = reasons.filter((r) => r.status === "UNKNOWN");
  const passed = reasons.filter((r) => r.status === "PASSED");

  let outcome: EligibilityOutcome;
  if (scheme.status === "CLOSED" || scheme.status === "DISCONTINUED") {
    outcome = "NOT_ELIGIBLE";
  } else if (hardFails.length > 0) {
    // Check if there is only 1 fixable soft/conditional gap vs hard exclusion
    outcome = "NOT_ELIGIBLE";
  } else if (softFails.length === 1 && passed.length > 0) {
    outcome = "ALMOST";
  } else if (softFails.length > 1) {
    outcome = "ALMOST";
  } else if (unknowns.length === reasons.length && reasons.length > 0) {
    outcome = "CANNOT_TELL";
  } else if (unknowns.length > 0) {
    outcome = passed.length > 0 ? "MAYBE" : "CANNOT_TELL";
  } else {
    outcome = "LIKELY";
  }

  const missingFields = Array.from(missingMap.entries()).map(([field, whyItMatters]) => ({
    field,
    whyItMatters,
  }));

  const estimatedBenefit =
    outcome === "LIKELY" || outcome === "MAYBE" || outcome === "ALMOST"
      ? computeSchemeBenefitEstimate(scheme, profile)
      : undefined;

  const nextStepLabel =
    outcome === "LIKELY" || outcome === "MAYBE"
      ? "Prepare documents & review official apply guide"
      : outcome === "ALMOST"
        ? "Resolve the flagged requirement (e.g. NPCI bank seeding) to qualify"
        : outcome === "CANNOT_TELL"
          ? "Answer the missing profile questions for a clearer preliminary check"
          : "Explore alternative schemes open to your profile";

  return {
    scheme,
    outcome,
    reasons,
    missingFields,
    estimatedBenefit,
    nextStepLabel,
    rulesetVersion: RULESET_VERSION,
  };
}

export function evaluateAllEligibleSchemes(
  schemes: Scheme[],
  profile: FarmerWizardProfile
): SchemeEligibilityResult[] {
  // Only evaluate VERIFIED (and STALE with warning) schemes; never UNVERIFIED or UNDER_REVIEW
  const evaluable = schemes.filter(
    (s) =>
      !s.isDemoFixture &&
      (s.trust.verificationState === "VERIFIED" || s.trust.verificationState === "STALE")
  );

  const results = evaluable.map((scheme) => evaluateSchemeForProfile(scheme, profile));

  const order: Record<EligibilityOutcome, number> = {
    LIKELY: 1,
    MAYBE: 2,
    ALMOST: 3,
    CANNOT_TELL: 4,
    NOT_ELIGIBLE: 5,
  };

  return results.sort((a, b) => order[a.outcome] - order[b.outcome]);
}
