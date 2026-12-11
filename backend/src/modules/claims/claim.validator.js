const { z } = require('zod');
const {
  CLAIM_STATUS_LIST,
  CLAIM_ISSUE_CATEGORIES,
} = require('../../config/constants');

const createClaimSchema = z.object({
  registeredProductId: z
    .string({ required_error: 'Registered product is required' })
    .trim()
    .min(3, 'Registered product ID is required'),
  issueCategory: z
    .string({ required_error: 'Issue category is required' })
    .trim()
    .refine((val) => CLAIM_ISSUE_CATEGORIES.includes(val), {
      message: 'Please select a valid issue category',
    }),
  description: z
    .string({ required_error: 'Issue description is required' })
    .trim()
    .min(10, 'Issue description must be at least 10 characters')
    .max(3000),
  issueDate: z.coerce.date({ required_error: 'Date issue was noticed is required' }),
  preferredServiceMethod: z
    .enum(['Authorized Service Center', 'Mail-In Repair', 'On-Site Inspection'])
    .optional()
    .default('Authorized Service Center'),
  evidenceIds: z.array(z.string().trim()).max(10).optional().default([]),
  customerId: z.string().trim().nullable().optional().default(null),
});

const listClaimsQuerySchema = z.object({
  search: z.string().trim().optional().default(''),
  status: z.enum(['', ...CLAIM_STATUS_LIST]).optional().default(''),
  issueCategory: z.string().trim().optional().default(''),
  registeredProductId: z.string().trim().optional().default(''),
  fromDate: z.string().trim().optional().default(''),
  toDate: z.string().trim().optional().default(''),
  sortBy: z.enum(['createdAt', 'claimNumber', 'status']).optional().default('createdAt'),
  sortOrder: z.enum(['asc', 'desc']).optional().default('desc'),
  page: z.coerce.number().int().min(1).optional().default(1),
  limit: z.coerce.number().int().min(1).max(100).optional().default(20),
});

const updateClaimStatusSchema = z.object({
  status: z.enum(CLAIM_STATUS_LIST, {
    errorMap: () => ({ message: 'Invalid claim status' }),
  }),
  note: z.string().trim().max(1000).optional().default(''),
  rejectionReason: z.string().trim().max(1000).optional().default(''),
});

const reviewClaimSchema = z
  .object({
    decision: z.enum(['Approved', 'Rejected'], {
      errorMap: () => ({ message: 'Decision must be Approved or Rejected' }),
    }),
    note: z.string().trim().max(1000).optional().default(''),
    rejectionReason: z.string().trim().max(1000).optional().default(''),
  })
  .superRefine((data, ctx) => {
    if (data.decision === 'Rejected' && !data.rejectionReason) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['rejectionReason'],
        message: 'A rejection reason is mandatory when rejecting a claim',
      });
    }
  });

const requestInformationSchema = z.object({
  message: z
    .string({ required_error: 'Request message is required' })
    .trim()
    .min(5, 'Please specify what information is required')
    .max(1000),
  requiredItems: z.array(z.string().trim().min(1)).optional().default([]),
});

const respondInformationSchema = z.object({
  message: z
    .string({ required_error: 'Response message is required' })
    .trim()
    .min(5, 'Please provide details responding to the reviewer request')
    .max(2000),
  evidenceIds: z.array(z.string().trim()).max(10).optional().default([]),
});

const cancelClaimSchema = z.object({
  reason: z
    .string({ required_error: 'Cancellation reason is required' })
    .trim()
    .min(3, 'Please provide a brief cancellation reason')
    .max(500),
});

module.exports = {
  createClaimSchema,
  listClaimsQuerySchema,
  updateClaimStatusSchema,
  reviewClaimSchema,
  requestInformationSchema,
  respondInformationSchema,
  cancelClaimSchema,
};
