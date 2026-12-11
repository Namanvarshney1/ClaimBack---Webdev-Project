const { z } = require('zod');

const listNotificationsQuerySchema = z.object({
  unreadOnly: z
    .enum(['true', 'false', ''])
    .optional()
    .default('')
    .transform((val) => val === 'true'),
  page: z.coerce.number().int().min(1).optional().default(1),
  limit: z.coerce.number().int().min(1).max(100).optional().default(30),
});

const updatePreferencesSchema = z
  .object({
    inAppEnabled: z.boolean().optional(),
    emailEnabled: z.boolean().optional(),
  })
  .strict();

module.exports = {
  listNotificationsQuerySchema,
  updatePreferencesSchema,
};
