const { z } = require('zod');
const {
  PRODUCT_STATUS_LIST,
  SERIAL_UNIQUENESS_SCOPE_LIST,
} = require('../../config/constants');

const serialRulesSchema = z
  .object({
    required: z.boolean().optional().default(true),
    uniquenessScope: z.enum(SERIAL_UNIQUENESS_SCOPE_LIST).optional().default('manufacturer_product'),
    pattern: z
      .string()
      .trim()
      .max(120)
      .optional()
      .default('')
      .refine((val) => {
        if (!val) return true;
        try {
          // Validate regex syntax safely
          new RegExp(val);
          return true;
        } catch {
          return false;
        }
      }, 'Serial pattern must be a valid regular expression'),
    exampleFormat: z.string().trim().max(80).optional().default(''),
  })
  .optional();

const createProductSchema = z.object({
  name: z
    .string({ required_error: 'Product name is required' })
    .trim()
    .min(2, 'Product name must be at least 2 characters')
    .max(160, 'Product name must be at most 160 characters'),
  brand: z
    .string({ required_error: 'Brand is required' })
    .trim()
    .min(1, 'Brand is required')
    .max(120),
  category: z
    .string({ required_error: 'Product category is required' })
    .trim()
    .min(2, 'Product category is required')
    .max(80),
  modelNumber: z
    .string({ required_error: 'Model number is required' })
    .trim()
    .min(2, 'Model number must be at least 2 characters')
    .max(80),
  description: z
    .string({ required_error: 'Product description is required' })
    .trim()
    .min(5, 'Product description must be at least 5 characters')
    .max(2000),
  specifications: z.record(z.string().trim().max(200)).optional().default({}),
  image: z.string().trim().max(300).optional().default('laptop'),
  serialNumberRules: serialRulesSchema,
  status: z.enum(PRODUCT_STATUS_LIST).optional().default('Active'),
  isVisible: z.boolean().optional().default(true),
});

const updateProductSchema = z
  .object({
    name: z.string().trim().min(2).max(160).optional(),
    brand: z.string().trim().min(1).max(120).optional(),
    category: z.string().trim().min(2).max(80).optional(),
    modelNumber: z.string().trim().min(2).max(80).optional(),
    description: z.string().trim().min(5).max(2000).optional(),
    specifications: z.record(z.string().trim().max(200)).optional(),
    image: z.string().trim().max(300).optional(),
    serialNumberRules: serialRulesSchema,
    isVisible: z.boolean().optional(),
  })
  .strict();

const updateProductStatusSchema = z.object({
  status: z.enum(PRODUCT_STATUS_LIST, {
    errorMap: () => ({ message: 'Status must be Active, Inactive, or Discontinued' }),
  }),
});

const listProductsQuerySchema = z.object({
  search: z.string().trim().optional().default(''),
  category: z.string().trim().optional().default(''),
  status: z.enum(['', ...PRODUCT_STATUS_LIST]).optional().default(''),
  manufacturerId: z.string().trim().optional().default(''),
  page: z.coerce.number().int().min(1).optional().default(1),
  limit: z.coerce.number().int().min(1).max(100).optional().default(20),
});

module.exports = {
  createProductSchema,
  updateProductSchema,
  updateProductStatusSchema,
  listProductsQuerySchema,
};
