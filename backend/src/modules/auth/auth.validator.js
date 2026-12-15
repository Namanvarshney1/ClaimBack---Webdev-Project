const { z } = require('zod');
const { PASSWORD_POLICY, PHONE_POLICY, ROLES } = require('../../config/constants');

const passwordSchema = z
  .string({ required_error: 'Password is required' })
  .min(PASSWORD_POLICY.MIN_LENGTH, PASSWORD_POLICY.MESSAGE)
  .regex(PASSWORD_POLICY.REGEX, PASSWORD_POLICY.MESSAGE);

const phoneSchema = z
  .string()
  .refine((val) => val === '' || PHONE_POLICY.REGEX.test(val), PHONE_POLICY.MESSAGE);

const registerSchema = z
  .object({
    fullName: z
      .string({ required_error: 'Full name is required' })
      .trim()
      .min(2, 'Full name must be at least 2 characters')
      .max(120, 'Full name must be at most 120 characters'),
    email: z
      .string({ required_error: 'Email address is required' })
      .trim()
      .email('Please provide a valid email address'),
    password: passwordSchema,
    phone: phoneSchema.optional().default(''),
    role: z
      .enum([ROLES.CUSTOMER], {
        errorMap: () => ({
          message: 'Self-registration is restricted to Customer accounts. Business accounts require administrator onboarding.',
        }),
      })
      .optional(),
  })
  .strict();

const loginSchema = z.object({
  email: z
    .string({ required_error: 'Email address is required' })
    .trim()
    .email('Please provide a valid email address'),
  password: z
    .string({ required_error: 'Password is required' })
    .min(1, 'Password is required'),
  rememberMe: z.boolean().optional().default(true),
});

const forgotPasswordSchema = z.object({
  email: z
    .string({ required_error: 'Email address is required' })
    .trim()
    .email('Please provide a valid email address'),
});

const resetPasswordSchema = z.object({
  token: z
    .string({ required_error: 'Reset token is required' })
    .trim()
    .min(10, 'Invalid reset token'),
  newPassword: passwordSchema,
});

const changePasswordSchema = z.object({
  currentPassword: z
    .string({ required_error: 'Current password is required' })
    .min(1, 'Current password is required'),
  newPassword: passwordSchema,
});

module.exports = {
  registerSchema,
  loginSchema,
  forgotPasswordSchema,
  resetPasswordSchema,
  changePasswordSchema,
};
