const express = require('express');
const { authenticate } = require('../../middleware/auth.middleware');
const { authorizeRoles } = require('../../middleware/rbac.middleware');
const { attachUserMemberships, requireBusinessTenant } = require('../../middleware/tenant.middleware');
const { validate } = require('../../middleware/validate.middleware');
const { ROLES, BUSINESS_TYPES } = require('../../config/constants');
const claimController = require('./claim.controller');
const serviceRequestController = require('../serviceRequests/serviceRequest.controller');
const { assignServiceCenterSchema } = require('../serviceRequests/serviceRequest.validator');
const {
  createClaimSchema,
  listClaimsQuerySchema,
  updateClaimStatusSchema,
  reviewClaimSchema,
  requestInformationSchema,
  respondInformationSchema,
  cancelClaimSchema,
} = require('./claim.validator');

const router = express.Router();

router.use(authenticate, attachUserMemberships);

router.post(
  '/',
  authorizeRoles(ROLES.CUSTOMER, ROLES.RETAILER),
  validate(createClaimSchema),
  claimController.submitClaim
);

router.get(
  '/my-claims',
  authorizeRoles(ROLES.CUSTOMER),
  validate(listClaimsQuerySchema, 'query'),
  claimController.listClaims
);

router.get(
  '/',
  authorizeRoles(
    ROLES.MANUFACTURER,
    ROLES.RETAILER,
    ROLES.SERVICE_CENTER,
    ROLES.CUSTOMER,
    ROLES.SUPER_ADMIN
  ),
  validate(listClaimsQuerySchema, 'query'),
  claimController.listClaims
);

router.get(
  '/:id',
  authorizeRoles(
    ROLES.CUSTOMER,
    ROLES.MANUFACTURER,
    ROLES.RETAILER,
    ROLES.SERVICE_CENTER,
    ROLES.SUPER_ADMIN
  ),
  claimController.getClaimById
);

router.patch(
  '/:id/status',
  authorizeRoles(ROLES.MANUFACTURER, ROLES.RETAILER, ROLES.SUPER_ADMIN),
  validate(updateClaimStatusSchema),
  claimController.updateClaimStatus
);

router.post(
  '/:id/review',
  authorizeRoles(ROLES.MANUFACTURER, ROLES.RETAILER, ROLES.SUPER_ADMIN),
  validate(reviewClaimSchema),
  claimController.reviewClaim
);

router.post(
  '/:id/request-information',
  authorizeRoles(ROLES.MANUFACTURER, ROLES.RETAILER, ROLES.SUPER_ADMIN),
  validate(requestInformationSchema),
  claimController.requestInformation
);

router.post(
  '/:id/respond',
  authorizeRoles(ROLES.CUSTOMER),
  validate(respondInformationSchema),
  claimController.respond
);

router.post(
  '/:id/cancel',
  authorizeRoles(ROLES.CUSTOMER),
  validate(cancelClaimSchema),
  claimController.cancelClaim
);

router.get(
  '/:id/activities',
  authorizeRoles(
    ROLES.CUSTOMER,
    ROLES.MANUFACTURER,
    ROLES.RETAILER,
    ROLES.SERVICE_CENTER,
    ROLES.SUPER_ADMIN
  ),
  claimController.getActivities
);

router.post(
  '/:id/assign-service-center',
  authorizeRoles(ROLES.MANUFACTURER),
  requireBusinessTenant({ businessTypes: [BUSINESS_TYPES.MANUFACTURER] }),
  validate(assignServiceCenterSchema),
  serviceRequestController.assignServiceCenter
);

module.exports = router;
