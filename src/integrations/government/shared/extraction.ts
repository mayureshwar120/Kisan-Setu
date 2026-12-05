export type AcquisitionLifecycleStage =
  | "SOURCE_DISCOVERED"
  | "IMPORTED_UNVERIFIED"
  | "UNDER_REVIEW"
  | "VERIFIED"
  | "PUBLISHED";

export interface FieldExtractionItem {
  value: string | string[];
  isUnknown: boolean;
  sourceEvidence: string;
  extractedAt: string;
}

export interface StructuredFieldExtraction {
  schemeName: FieldExtractionItem;
  shortDescription: FieldExtractionItem;
  detailedDescription: FieldExtractionItem;
  benefits: FieldExtractionItem;
  eligibilityCriteria: FieldExtractionItem;
  exclusionConditions: FieldExtractionItem;
  requiredDocuments: FieldExtractionItem;
  applicationProcedure: FieldExtractionItem;
  applicationDeadlines: FieldExtractionItem;
  benefitAmountOrSubsidy: FieldExtractionItem;
  department: FieldExtractionItem;
  applicableGeography: FieldExtractionItem;
  officialApplicationPortal: FieldExtractionItem;
  helplineDetails: FieldExtractionItem;
  sourceReferences: FieldExtractionItem;
}

/**
 * Computes which structured extraction keys are still recorded as unknown.
 */
export function computeMissingExtractionFields(
  extraction: StructuredFieldExtraction
): (keyof StructuredFieldExtraction)[] {
  return (
    Object.keys(extraction) as (keyof StructuredFieldExtraction)[]
  ).filter((key) => extraction[key].isUnknown);
}
