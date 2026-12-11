const { z } = require('zod');

const runJobSchema = z.object({
  simulationDate: z.coerce.date().optional(),
});

const updateJobConfigSchema = z.object({
  enabled: z.boolean().optional(),
  intervalMs: z.coerce.number().int().min(5000).max(86400000 * 7).optional(),
  reminderWindows: z
    .array(z.coerce.number().int().min(0).max(365))
    .min(1, 'Provide at least one reminder window')
    .max(10)
    .optional(),
  batchSize: z.coerce.number().int().min(1).max(500).optional(),
});

module.exports = {
  runJobSchema,
  updateJobConfigSchema,
};
