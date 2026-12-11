const { z } = require('zod');
const { DATE_PRESETS } = require('../../utils/dateRange');

const analyticsQuerySchema = z.object({
  preset: z.enum(['', ...DATE_PRESETS]).optional().default(''),
  fromDate: z.string().trim().optional().default(''),
  toDate: z.string().trim().optional().default(''),
  granularity: z.enum(['day', 'month']).optional().default('month'),
});

module.exports = {
  analyticsQuerySchema,
};
