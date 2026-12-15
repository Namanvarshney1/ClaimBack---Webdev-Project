const { z } = require('zod');
const { ALL_ROLES, ACCOUNT_STATUS_LIST, PHONE_POLICY } = require('../../config/constants');

const updateProfileSchema = z
  .object({
    fullName: z
      .string()
      .trim()
      .min(2, 'Full name must be at least 2 characters')
      .max(120, 'Full name must be at most 120 characters')
      .optional(),
    phone: z
      .string()
      .refine((val) => val === '' || PHONE_POLICY.REGEX.test(val), PHONE_POLICY.MESSAGE)
      .optional(),
  })
  .strict();

const listUsersQuerySchema = z.object({
  search: z.string().trim().optional().default(''),
  role: z.enum(['', ...ALL_ROLES]).optional().default(''),
  accountStatus: z.enum(['', ...ACCOUNT_STATUS_LIST]).optional().default(''),
  page: z.coerce.number().int().min(1).optional().default(1),
  limit: z.coerce.number().int().min(1).max(100).optional().default(20),
});

const updateUserStatusSchema = z.object({
  accountStatus: z.enum(ACCOUNT_STATUS_LIST, {
    errorMap: () => ({ message: 'Invalid account status' }),
  }),
});

module.exports = {
  updateProfileSchema,
  listUsersQuerySchema,
  updateUserStatusSchema,
};
