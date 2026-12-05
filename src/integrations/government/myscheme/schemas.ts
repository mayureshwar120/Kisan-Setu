import { z } from "zod";

export const mySchemeSearchHitSchema = z.object({
  slug: z.string().trim().min(1),
  schemeId: z.string().trim().min(1),
  schemeName: z.string().trim().min(1),
  schemeShortTitle: z.string().trim().optional(),
  nodalMinistryName: z.string().trim().optional(),
  nodalDepartmentName: z.string().trim().optional(),
  stateName: z.string().trim().optional(),
  level: z.string().trim().optional(),
  briefDescription: z.string().trim().optional(),
  tags: z.array(z.string().trim()).optional(),
  schemeCategory: z.array(z.string().trim()).optional(),
  benefitTypes: z.array(z.string().trim()).optional(),
});

export const mySchemeSearchPayloadSchema = z.object({
  items: z.array(mySchemeSearchHitSchema),
  totalCount: z.number().int().min(0),
  page: z.number().int().min(1).default(1),
  limit: z.number().int().min(1).max(100).default(25),
});

export const mySchemeDocumentSchema = z.object({
  documentName: z.string().trim().min(1),
  description: z.string().trim().optional(),
  mandatory: z.boolean().optional(),
});

export const mySchemeFaqSchema = z.object({
  question: z.string().trim().min(1),
  answer: z.string().trim().min(1),
});

export const mySchemeApplicationModeSchema = z.object({
  mode: z.string().trim().min(1),
  steps: z.array(z.string().trim().min(1)).min(1),
  portalUrl: z.string().trim().url().optional(),
});

export const mySchemeDetailSchema = z.object({
  slug: z.string().trim().min(1),
  schemeId: z.string().trim().min(1),
  schemeName: z.string().trim().min(1),
  schemeNameHi: z.string().trim().optional(),
  schemeShortTitle: z.string().trim().optional(),
  nodalMinistryName: z.string().trim().min(1),
  nodalDepartmentName: z.string().trim().optional(),
  level: z.string().trim().min(1),
  beneficiaryStates: z.array(z.string().trim()).optional(),
  schemeCategory: z.array(z.string().trim()).optional(),
  tags: z.array(z.string().trim()).optional(),
  briefDescription: z.string().trim().min(1),
  detailedDescription: z.string().trim().optional(),
  benefits: z.array(z.string().trim().min(1)).min(1),
  benefitType: z.string().trim().optional(),
  maxBenefitInr: z.number().int().nonnegative().optional(),
  eligibilityCriteria: z.array(z.string().trim().min(1)).min(1),
  exclusions: z.array(z.string().trim()).optional(),
  applicationProcess: z.array(mySchemeApplicationModeSchema).default([]),
  officialUrl: z.string().trim().url().optional(),
  mySchemePortalUrl: z.string().trim().url().optional(),
  publishedDate: z.string().trim().optional(),
  lastUpdatedDate: z.string().trim().optional(),
  documents: z.array(mySchemeDocumentSchema).optional(),
  faqs: z.array(mySchemeFaqSchema).optional(),
});

export const mySchemeDocumentsResponseSchema = z.object({
  documents: z.array(mySchemeDocumentSchema),
});

export const mySchemeFaqsResponseSchema = z.object({
  faqs: z.array(mySchemeFaqSchema),
});
