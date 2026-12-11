const { z } = require('zod');
const {
  BUSINESS_TYPE_LIST,
  BUSINESS_STATUS_LIST,
  MEMBERSHIP_ROLE_LIST,
  MEMBERSHIP_STATUS_LIST,
  RELATIONSHIP_TYPE_LIST,
  RELATIONSHIP_STATUS_LIST,
} = require('../../config/constants');

const addressSchema = z
  .object({
    street: z.string().trim().max(200).optional().default(''),
    city: z.string().trim().max(100).optional().default(''),
    state: z.string().trim().max(100).optional().default(''),
    postalCode: z.string().trim().max(30).optional().default(''),
  })
  .optional()
  .default({});

const createBusinessSchema = z.object({
  name: z
    .string({ required_error: 'Business name is required' })
    .trim()
    .min(2, 'Business name must be at least 2 characters')
    .max(160, 'Business name must be at most 160 characters'),
  businessType: z.enum(BUSINESS_TYPE_LIST, {
    errorMap: () => ({ message: 'Business type must be Manufacturer, Retailer, or Service Center' }),
  }),
  email: z
    .string({ required_error: 'Business email is required' })
    .trim()
    .email('Please provide a valid business email'),
  phone: z.string().trim().max(30).optional().default(''),
  address: addressSchema,
  country: z.string().trim().max(100).optional().default(''),
  registrationDetails: z.string().trim().max(200).optional().default(''),
  status: z.enum(BUSINESS_STATUS_LIST).optional(),
});

const updateBusinessSchema = z
  .object({
    name: z.string().trim().min(2).max(160).optional(),
    email: z.string().trim().email('Please provide a valid business email').optional(),
    phone: z.string().trim().max(30).optional(),
    address: addressSchema.optional(),
    country: z.string().trim().max(100).optional(),
    registrationDetails: z.string().trim().max(200).optional(),
  })
  .strict();

const updateBusinessStatusSchema = z.object({
  status: z.enum(BUSINESS_STATUS_LIST, {
    errorMap: () => ({ message: 'Invalid business status' }),
  }),
});

const listBusinessesQuerySchema = z.object({
  search: z.string().trim().optional().default(''),
  businessType: z.enum(['', ...BUSINESS_TYPE_LIST]).optional().default(''),
  status: z.enum(['', ...BUSINESS_STATUS_LIST]).optional().default(''),
  page: z.coerce.number().int().min(1).optional().default(1),
  limit: z.coerce.number().int().min(1).max(100).optional().default(20),
});

const createInvitationSchema = z.object({
  email: z
    .string({ required_error: 'Invitee email is required' })
    .trim()
    .email('Please provide a valid email address'),
  role: z.enum(MEMBERSHIP_ROLE_LIST, {
    errorMap: () => ({ message: 'Invalid workspace role' }),
  }),
  permissions: z.array(z.string().trim()).optional().default([]),
  expiresInDays: z.coerce.number().int().min(1).max(30).optional().default(7),
});

const acceptInvitationSchema = z.object({
  token: z
    .string({ required_error: 'Invitation token is required' })
    .trim()
    .min(10, 'Invalid invitation token'),
});

const updateMembershipSchema = z
  .object({
    role: z.enum(MEMBERSHIP_ROLE_LIST).optional(),
    permissions: z.array(z.string().trim()).optional(),
    membershipStatus: z.enum(MEMBERSHIP_STATUS_LIST).optional(),
  })
  .strict();

const createRelationshipSchema = z.object({
  targetBusinessId: z
    .string({ required_error: 'Target business ID is required' })
    .trim()
    .min(3, 'Target business ID is required'),
  relationshipType: z.enum(RELATIONSHIP_TYPE_LIST, {
    errorMap: () => ({
      message: 'Relationship type must be Manufacturer-Retailer or Manufacturer-ServiceCenter',
    }),
  }),
});

const updateRelationshipStatusSchema = z.object({
  status: z.enum(RELATIONSHIP_STATUS_LIST, {
    errorMap: () => ({ message: 'Invalid relationship status' }),
  }),
});

module.exports = {
  createBusinessSchema,
  updateBusinessSchema,
  updateBusinessStatusSchema,
  listBusinessesQuerySchema,
  createInvitationSchema,
  acceptInvitationSchema,
  updateMembershipSchema,
  createRelationshipSchema,
  updateRelationshipStatusSchema,
};
