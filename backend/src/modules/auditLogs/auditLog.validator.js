const { z } = require('zod');

const listAuditLogsQuerySchema = z.object({
  search: z.string().trim().optional().default(''),
  action: z.string().trim().optional().default(''),
  entityType: z.string().trim().optional().default(''),
  actorId: z.string().trim().optional().default(''),
  businessId: z.string().trim().optional().default(''),
  fromDate: z.string().trim().optional().default(''),
  toDate: z.string().trim().optional().default(''),
  sortOrder: z.enum(['asc', 'desc']).optional().default('desc'),
  page: z.coerce.number().int().min(1).optional().default(1),
  limit: z.coerce.number().int().min(1).max(100).optional().default(25),
});

module.exports = {
  listAuditLogsQuerySchema,
};
