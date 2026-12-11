const express = require('express');
const { authenticate } = require('../../middleware/auth.middleware');
const { authorizeRoles } = require('../../middleware/rbac.middleware');
const { attachUserMemberships, requireBusinessTenant } = require('../../middleware/tenant.middleware');
const { validate } = require('../../middleware/validate.middleware');
const { ROLES, BUSINESS_TYPES } = require('../../config/constants');
const warrantyController = require('./warranty.controller');
const registrationController = require('../registrations/registration.controller');
const { listRegistrationsQuerySchema } = require('../registrations/registration.validator');
const {
  createPolicySchema,
  updatePolicySchema,
  updatePolicyStatusSchema,
  listPoliciesQuerySchema,
  checkEligibilitySchema,
} = require('./warranty.validator');

const router = express.Router();

router.use(authenticate, attachUserMemberships);

router.post(
  '/policies',
  authorizeRoles(ROLES.MANUFACTURER),
  requireBusinessTenant({ businessTypes: [BUSINESS_TYPES.MANUFACTURER] }),
  validate(createPolicySchema),
  warrantyController.createPolicy
);

router.get(
  '/policies',
  authorizeRoles(ROLES.MANUFACTURER, ROLES.RETAILER, ROLES.CUSTOMER, ROLES.SUPER_ADMIN),
  validate(listPoliciesQuerySchema, 'query'),
  warrantyController.listPolicies
);

router.get(
  '/policies/:id',
  authorizeRoles(ROLES.MANUFACTURER, ROLES.RETAILER, ROLES.CUSTOMER, ROLES.SUPER_ADMIN),
  warrantyController.getPolicyById
);

router.patch(
  '/policies/:id',
  authorizeRoles(ROLES.MANUFACTURER),
  requireBusinessTenant({ businessTypes: [BUSINESS_TYPES.MANUFACTURER] }),
  validate(updatePolicySchema),
  warrantyController.updatePolicy
);

router.patch(
  '/policies/:id/status',
  authorizeRoles(ROLES.MANUFACTURER),
  requireBusinessTenant({ businessTypes: [BUSINESS_TYPES.MANUFACTURER] }),
  validate(updatePolicyStatusSchema),
  warrantyController.updatePolicyStatus
);

router.post(
  '/check-eligibility',
  authorizeRoles(ROLES.CUSTOMER, ROLES.MANUFACTURER, ROLES.RETAILER, ROLES.SUPER_ADMIN),
  validate(checkEligibilitySchema),
  warrantyController.checkEligibility
);

router.get(
  '/registrations',
  authorizeRoles(ROLES.CUSTOMER, ROLES.MANUFACTURER, ROLES.RETAILER, ROLES.SUPER_ADMIN),
  validate(listRegistrationsQuerySchema, 'query'),
  registrationController.listRegistrations
);

router.get(
  '/registrations/:id',
  authorizeRoles(ROLES.CUSTOMER, ROLES.MANUFACTURER, ROLES.RETAILER, ROLES.SUPER_ADMIN),
  registrationController.getRegistrationById
);

module.exports = router;
