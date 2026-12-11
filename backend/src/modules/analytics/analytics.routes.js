const express = require('express');
const { authenticate } = require('../../middleware/auth.middleware');
const { authorizeRoles } = require('../../middleware/rbac.middleware');
const { attachUserMemberships, requireBusinessTenant } = require('../../middleware/tenant.middleware');
const { validate } = require('../../middleware/validate.middleware');
const { ROLES, BUSINESS_TYPES } = require('../../config/constants');
const analyticsController = require('./analytics.controller');
const { analyticsQuerySchema } = require('./analytics.validator');

const router = express.Router();

router.use(authenticate, attachUserMemberships);

router.get('/overview', validate(analyticsQuerySchema, 'query'), analyticsController.getOverview);
router.get('/trends', validate(analyticsQuerySchema, 'query'), analyticsController.getTrends);
router.get('/claims', validate(analyticsQuerySchema, 'query'), analyticsController.getClaims);
router.get('/registrations', validate(analyticsQuerySchema, 'query'), analyticsController.getRegistrations);
router.get('/services', validate(analyticsQuerySchema, 'query'), analyticsController.getServices);
router.get(
  '/businesses',
  authorizeRoles(ROLES.SUPER_ADMIN),
  validate(analyticsQuerySchema, 'query'),
  analyticsController.getBusinesses
);

// SRS Section 10.10 explicit role endpoints
router.get(
  '/customer',
  authorizeRoles(ROLES.CUSTOMER),
  validate(analyticsQuerySchema, 'query'),
  analyticsController.getCustomer
);
router.get(
  '/manufacturer',
  authorizeRoles(ROLES.MANUFACTURER),
  requireBusinessTenant({ businessTypes: [BUSINESS_TYPES.MANUFACTURER] }),
  validate(analyticsQuerySchema, 'query'),
  analyticsController.getManufacturer
);
router.get(
  '/retailer',
  authorizeRoles(ROLES.RETAILER),
  requireBusinessTenant({ businessTypes: [BUSINESS_TYPES.RETAILER] }),
  validate(analyticsQuerySchema, 'query'),
  analyticsController.getRetailer
);
router.get(
  '/service-center',
  authorizeRoles(ROLES.SERVICE_CENTER),
  requireBusinessTenant({ businessTypes: [BUSINESS_TYPES.SERVICE_CENTER] }),
  validate(analyticsQuerySchema, 'query'),
  analyticsController.getServiceCenter
);
router.get(
  '/platform',
  authorizeRoles(ROLES.SUPER_ADMIN),
  validate(analyticsQuerySchema, 'query'),
  analyticsController.getPlatform
);

module.exports = router;
