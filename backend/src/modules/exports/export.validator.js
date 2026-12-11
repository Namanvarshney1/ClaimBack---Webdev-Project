const { z } = require('zod');

const EXPORT_RESOURCES = Object.freeze([
  'products',
  'policies',
  'registrations',
  'verifications',
  'claims',
  'service-requests',
  'audit-logs',
  'analytics',
]);

const exportParamsSchema = z.object({
  resource: z.enum(EXPORT_RESOURCES, {
    errorMap: () => ({ message: 'Unsupported CSV export resource' }),
  }),
});

const exportQuerySchema = z.object({
  search: z.string().trim().optional().default(''),
  status: z.string().trim().optional().default(''),
  category: z.string().trim().optional().default(''),
  issueCategory: z.string().trim().optional().default(''),
  verificationStatus: z.string().trim().optional().default(''),
  warrantyStatus: z.string().trim().optional().default(''),
  assignmentStatus: z.string().trim().optional().default(''),
  repairStatus: z.string().trim().optional().default(''),
  action: z.string().trim().optional().default(''),
  entityType: z.string().trim().optional().default(''),
  preset: z.string().trim().optional().default(''),
  fromDate: z.string().trim().optional().default(''),
  toDate: z.string().trim().optional().default(''),
  fields: z.string().trim().optional().default(''),
});

module.exports = {
  EXPORT_RESOURCES,
  exportParamsSchema,
  exportQuerySchema,
};
