import type { FarmerWizardProfile, LandRange, Scheme } from "@/types/domain";

function landRangeToAcres(range?: LandRange): number {
  switch (range) {
    case "LANDLESS":
      return 0;
    case "UP_TO_2_ACRES":
      return 1.5;
    case "2_TO_5_ACRES":
      return 3.5;
    case "5_TO_10_ACRES":
      return 7;
    case "ABOVE_10_ACRES":
      return 12;
    default:
      return 2;
  }
}

export function computeSchemeBenefitEstimate(
  scheme: Scheme,
  profile?: FarmerWizardProfile,
  customUnitCost?: number
):
  | {
      min: number;
      max: number;
      assumptions: string[];
      formulaText: string;
    }
  | undefined {
  const formula = scheme.benefitFormula;
  if (!formula) return undefined;

  if (formula.type === "FIXED_ANNUAL") {
    // Check if scheme is hectare-capped like Cotton/Soyabean relief
    if (scheme.slug.includes("kapus")) {
      const acres = landRangeToAcres(profile?.landRange);
      const hectares = Math.min(2, Math.max(0.4, acres * 0.4047));
      const est = Math.round(hectares * 5000);
      return {
        min: 2000,
        max: Math.min(formula.maxCeilingInr ?? 10000, Math.max(est, 5000)),
        assumptions: [
          `Estimated cultivated area ~${hectares.toFixed(1)} ha (capped at 2.0 ha)`,
          `Verified rate: ₹5,000/hectare (${formula.sourceRef})`,
        ],
        formulaText: formula.formulaText,
      };
    }

    const amt = formula.fixedAmountInr ?? scheme.maxBenefitInr;
    return {
      min: amt,
      max: amt,
      assumptions: [
        "Fixed annual payout per eligible farmer family",
        `Rate verified as of ${formula.rateDate} (${formula.sourceRef})`,
      ],
      formulaText: formula.formulaText,
    };
  }

  if (formula.type === "PERCENT_SUBSIDY") {
    const baseCost = customUnitCost ?? formula.unitCostDefaultInr ?? 100000;
    const rate = formula.ratePercent ?? 50;
    const isSmallOrMarginal =
      profile?.landRange === "UP_TO_2_ACRES" ||
      profile?.landRange === "2_TO_5_ACRES" ||
      profile?.farmerType === "MARGINAL" ||
      profile?.farmerType === "SMALL";

    const effectiveRate =
      scheme.slug.includes("drip") && !isSmallOrMarginal ? 75 : rate;
    const computed = Math.round((baseCost * effectiveRate) / 100);
    const capped = Math.min(computed, formula.maxCeilingInr ?? computed);

    return {
      min: Math.round(capped * 0.7),
      max: capped,
      assumptions: [
        `Indicative system/unit cost: ₹${baseCost.toLocaleString("en-IN")}`,
        `Subsidy rate applied: ${effectiveRate}% (subject to official ceiling)`,
        `Estimate only — final sanction depends on department inspection (${formula.sourceRef})`,
      ],
      formulaText: formula.formulaText,
    };
  }

  if (formula.type === "PER_ACRE_PREMIUM") {
    const acres = Math.max(1, landRangeToAcres(profile?.landRange));
    const sumInsuredPerAcre = customUnitCost ?? formula.unitCostDefaultInr ?? 22000;
    const totalSumInsured = Math.round(acres * sumInsuredPerAcre);
    const premiumRate = formula.ratePercent ?? 1.5;
    const farmerPremium = Math.round((totalSumInsured * premiumRate) / 100);

    return {
      min: Math.round(totalSumInsured * 0.5),
      max: totalSumInsured,
      assumptions: [
        `Illustrative area: ${acres} acre(s) × ₹${sumInsuredPerAcre.toLocaleString("en-IN")} sum insured`,
        `Estimated farmer premium (${premiumRate}% Rabi cap): ~₹${farmerPremium.toLocaleString("en-IN")}`,
        "Actual Sum Insured varies by district & notified crop scale of finance",
      ],
      formulaText: formula.formulaText,
    };
  }

  return undefined;
}
