const { z } = require('zod');
const {
  WARRANTY_POLICY_STATUS_LIST,
  WARRANTY_START_RULE_LIST,
} = require('../../config/constants');

const coverageItemSchema = z.object({
  component: z.string().trim().min(1, 'Component name is required').max(120),
  durationMonths: z.coerce.number().int().min(1).max(240),
  notes: z.string().trim().max(300).optional().default(''),
});

const createPolicySchema = z.object({
  name: z
    .string({ required_error: 'Policy name is required' })
    .trim()
    .min(2, 'Policy name must be at least 2 characters')
    .max(160),
  policyCode: z
    .string({ required_error: 'Policy code is required' })
    .trim()
    .min(2, 'Policy code is required')
    .max(40),
  productIds: z.array(z.string().trim()).optional().default([]),
  category: z.string().trim().max(80).optional().default(''),
  durationMonths: z.coerce
    .number({ required_error: 'Warranty duration is required' })
    .int()
    .min(1, 'Duration must be at least 1 month')
    .max(240, 'Duration must be at most 240 months'),
  startRule: z.enum(WARRANTY_START_RULE_LIST).optional().default('purchase_date'),
  coverage: z.array(coverageItemSchema).optional().default([]),
  exclusions: z.array(z.string().trim().min(1)).optional().default([]),
  terms: z
    .string({ required_error: 'Terms and conditions are required' })
    .trim()
    .min(5, 'Terms and conditions must be at least 5 characters')
    .max(4000),
  effectiveFrom: z.coerce.date({ required_error: 'Effective from date is required' }),
  effectiveUntil: z.coerce.date().nullable().optional().default(null),
  status: z.enum(WARRANTY_POLICY_STATUS_LIST).optional().default('Active'),
});

const updatePolicySchema = z
  .object({
    name: z.string().trim().min(2).max(160).optional(),
    productIds: z.array(z.string().trim()).optional(),
    category: z.string().trim().max(80).optional(),
    durationMonths: z.coerce.number().int().min(1).max(240).optional(),
    startRule: z.enum(WARRANTY_START_RULE_LIST).optional(),
    coverage: z.array(coverageItemSchema).optional(),
    exclusions: z.array(z.string().trim().min(1)).optional(),
    terms: z.string().trim().min(5).max(4000).optional(),
    effectiveFrom: z.coerce.date().optional(),
    effectiveUntil: z.coerce.date().nullable().optional(),
  })
  .strict();

const updatePolicyStatusSchema = z.object({
  status: z.enum(WARRANTY_POLICY_STATUS_LIST, {
    errorMap: () => ({ message: 'Status must be Active, Inactive, or Retired' }),
  }),
});

const listPoliciesQuerySchema = z.object({
  search: z.string().trim().optional().default(''),
  productId: z.string().trim().optional().default(''),
  category: z.string().trim().optional().default(''),
  status: z.enum(['', ...WARRANTY_POLICY_STATUS_LIST]).optional().default(''),
  page: z.coerce.number().int().min(1).optional().default(1),
  limit: z.coerce.number().int().min(1).max(100).optional().default(20),
});

const checkEligibilitySchema = z.object({
  registeredProductId: z
    .string({ required_error: 'Registered product ID is required' })
    .trim()
    .min(3),
  componentName: z.string().trim().max(120).optional().default(''),
  issueDescription: z.string().trim().max(1000).optional().default(''),
});

module.exports = {
  createPolicySchema,
  updatePolicySchema,
  updatePolicyStatusSchema,
  listPoliciesQuerySchema,
  checkEligibilitySchema,
};
