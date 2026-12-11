const express = require('express');
const { authenticate } = require('../../middleware/auth.middleware');
const { authorizeRoles } = require('../../middleware/rbac.middleware');
const { attachUserMemberships } = require('../../middleware/tenant.middleware');
const { validate } = require('../../middleware/validate.middleware');
const { ROLES } = require('../../config/constants');
const registrationController = require('./registration.controller');
const {
  createRegistrationSchema,
  updateRegistrationSchema,
  verifyRegistrationSchema,
  correctionRequestSchema,
  listRegistrationsQuerySchema,
} = require('./registration.validator');

const router = express.Router();

router.use(authenticate, attachUserMemberships);

router.post(
  '/',
  authorizeRoles(ROLES.CUSTOMER, ROLES.RETAILER),
  validate(createRegistrationSchema),
  registrationController.registerProduct
);

router.get(
  '/my-products',
  authorizeRoles(ROLES.CUSTOMER),
  validate(listRegistrationsQuerySchema, 'query'),
  registrationController.listRegistrations
);

router.get(
  '/:id',
  authorizeRoles(ROLES.CUSTOMER, ROLES.MANUFACTURER, ROLES.RETAILER, ROLES.SUPER_ADMIN),
  registrationController.getRegistrationById
);

router.patch(
  '/:id',
  authorizeRoles(ROLES.CUSTOMER),
  validate(updateRegistrationSchema),
  registrationController.updateRegistration
);

router.post(
  '/:id/verify',
  authorizeRoles(ROLES.MANUFACTURER, ROLES.RETAILER, ROLES.SUPER_ADMIN),
  validate(verifyRegistrationSchema),
  registrationController.verifyRegistration
);

router.post(
  '/:id/correction-request',
  authorizeRoles(ROLES.CUSTOMER),
  validate(correctionRequestSchema),
  registrationController.requestCorrection
);

router.get(
  '/:id/warranty-card',
  authorizeRoles(ROLES.CUSTOMER, ROLES.MANUFACTURER, ROLES.RETAILER, ROLES.SUPER_ADMIN),
  registrationController.getWarrantyCard
);

module.exports = router;
