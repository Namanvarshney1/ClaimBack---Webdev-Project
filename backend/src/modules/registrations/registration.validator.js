const { z } = require('zod');
const {
  REGISTRATION_STATUS_LIST,
  WARRANTY_STATUS_LIST,
} = require('../../config/constants');

const createRegistrationSchema = z.object({
  productId: z
    .string({ required_error: 'Product ID is required' })
    .trim()
    .min(3, 'Product ID is required'),
  serialNumber: z
    .string({ required_error: 'Serial number is required' })
    .trim()
    .min(1, 'Serial number is required')
    .max(80, 'Serial number must be at most 80 characters'),
  purchaseDate: z.coerce.date({ required_error: 'Purchase date is required' }),
  retailerId: z.string().trim().nullable().optional().default(null),
  warrantyPolicyId: z.string().trim().nullable().optional().default(null),
  invoiceId: z.string().trim().nullable().optional().default(null),
  customerId: z.string().trim().nullable().optional().default(null),
});

const updateRegistrationSchema = z
  .object({
    serialNumber: z.string().trim().min(1).max(80).optional(),
    purchaseDate: z.coerce.date().optional(),
    retailerId: z.string().trim().nullable().optional(),
    invoiceId: z.string().trim().nullable().optional(),
  })
  .strict();

const verifyRegistrationSchema = z
  .object({
    decision: z.enum(['Verified', 'Rejected'], {
      errorMap: () => ({ message: 'Decision must be Verified or Rejected' }),
    }),
    rejectionReason: z.string().trim().max(500).optional().default(''),
  })
  .superRefine((data, ctx) => {
    if (data.decision === 'Rejected' && !data.rejectionReason) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['rejectionReason'],
        message: 'A rejection reason is required when rejecting a registration',
      });
    }
  });

const correctionRequestSchema = z.object({
  reason: z
    .string({ required_error: 'Reason for correction is required' })
    .trim()
    .min(5, 'Please explain the requested correction (at least 5 characters)')
    .max(500),
  requestedFields: z
    .object({
      serialNumber: z.string().trim().max(80).optional(),
      purchaseDate: z.string().trim().max(40).optional(),
      retailerName: z.string().trim().max(120).optional(),
    })
    .optional()
    .default({}),
});

const listRegistrationsQuerySchema = z.object({
  search: z.string().trim().optional().default(''),
  verificationStatus: z.enum(['', ...REGISTRATION_STATUS_LIST]).optional().default(''),
  warrantyStatus: z.enum(['', ...WARRANTY_STATUS_LIST]).optional().default(''),
  page: z.coerce.number().int().min(1).optional().default(1),
  limit: z.coerce.number().int().min(1).max(100).optional().default(20),
});

module.exports = {
  createRegistrationSchema,
  updateRegistrationSchema,
  verifyRegistrationSchema,
  correctionRequestSchema,
  listRegistrationsQuerySchema,
};
