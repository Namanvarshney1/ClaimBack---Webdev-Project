const express = require('express');
const { authenticate } = require('../../middleware/auth.middleware');
const { authorizeRoles } = require('../../middleware/rbac.middleware');
const { attachUserMemberships, requireBusinessTenant } = require('../../middleware/tenant.middleware');
const { validate } = require('../../middleware/validate.middleware');
const { ROLES, BUSINESS_TYPES } = require('../../config/constants');
const productController = require('./product.controller');
const {
  createProductSchema,
  updateProductSchema,
  updateProductStatusSchema,
  listProductsQuerySchema,
} = require('./product.validator');

const router = express.Router();

router.use(authenticate, attachUserMemberships);

router.post(
  '/',
  authorizeRoles(ROLES.MANUFACTURER),
  requireBusinessTenant({ businessTypes: [BUSINESS_TYPES.MANUFACTURER] }),
  validate(createProductSchema),
  productController.createProduct
);

router.get(
  '/',
  authorizeRoles(ROLES.MANUFACTURER, ROLES.RETAILER, ROLES.CUSTOMER, ROLES.SUPER_ADMIN),
  validate(listProductsQuerySchema, 'query'),
  productController.listProducts
);

router.get(
  '/search',
  authorizeRoles(ROLES.MANUFACTURER, ROLES.RETAILER, ROLES.CUSTOMER, ROLES.SUPER_ADMIN),
  validate(listProductsQuerySchema, 'query'),
  productController.listProducts
);

router.get(
  '/:id/authorized-retailers',
  authorizeRoles(ROLES.CUSTOMER, ROLES.MANUFACTURER, ROLES.RETAILER, ROLES.SUPER_ADMIN),
  productController.getAuthorizedRetailers
);

router.get(
  '/:id',
  authorizeRoles(ROLES.MANUFACTURER, ROLES.RETAILER, ROLES.CUSTOMER, ROLES.SUPER_ADMIN),
  productController.getProductById
);

router.patch(
  '/:id',
  authorizeRoles(ROLES.MANUFACTURER),
  requireBusinessTenant({ businessTypes: [BUSINESS_TYPES.MANUFACTURER] }),
  validate(updateProductSchema),
  productController.updateProduct
);

router.patch(
  '/:id/status',
  authorizeRoles(ROLES.MANUFACTURER),
  requireBusinessTenant({ businessTypes: [BUSINESS_TYPES.MANUFACTURER] }),
  validate(updateProductStatusSchema),
  productController.updateProductStatus
);

module.exports = router;
