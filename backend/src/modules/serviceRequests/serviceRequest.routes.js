const express = require('express');
const { authenticate } = require('../../middleware/auth.middleware');
const { authorizeRoles } = require('../../middleware/rbac.middleware');
const { attachUserMemberships, requireBusinessTenant } = require('../../middleware/tenant.middleware');
const { validate } = require('../../middleware/validate.middleware');
const { ROLES, BUSINESS_TYPES } = require('../../config/constants');
const serviceRequestController = require('./serviceRequest.controller');
const {
  listServiceRequestsQuerySchema,
  declineAssignmentSchema,
  inspectionSchema,
  updateRepairStatusSchema,
  finalReportSchema,
} = require('./serviceRequest.validator');

const router = express.Router();

router.use(authenticate, attachUserMemberships);

router.get(
  '/',
  authorizeRoles(ROLES.SERVICE_CENTER, ROLES.MANUFACTURER, ROLES.SUPER_ADMIN),
  validate(listServiceRequestsQuerySchema, 'query'),
  serviceRequestController.listServiceRequests
);

router.get(
  '/:id',
  authorizeRoles(ROLES.SERVICE_CENTER, ROLES.MANUFACTURER, ROLES.SUPER_ADMIN),
  serviceRequestController.getServiceRequestById
);

router.post(
  '/:id/accept',
  authorizeRoles(ROLES.SERVICE_CENTER),
  requireBusinessTenant({ businessTypes: [BUSINESS_TYPES.SERVICE_CENTER] }),
  serviceRequestController.accept
);

router.post(
  '/:id/decline',
  authorizeRoles(ROLES.SERVICE_CENTER),
  requireBusinessTenant({ businessTypes: [BUSINESS_TYPES.SERVICE_CENTER] }),
  validate(declineAssignmentSchema),
  serviceRequestController.decline
);

router.post(
  '/:id/inspection',
  authorizeRoles(ROLES.SERVICE_CENTER),
  requireBusinessTenant({ businessTypes: [BUSINESS_TYPES.SERVICE_CENTER] }),
  validate(inspectionSchema),
  serviceRequestController.inspection
);

router.patch(
  '/:id/status',
  authorizeRoles(ROLES.SERVICE_CENTER),
  requireBusinessTenant({ businessTypes: [BUSINESS_TYPES.SERVICE_CENTER] }),
  validate(updateRepairStatusSchema),
  serviceRequestController.updateStatus
);

router.post(
  '/:id/report',
  authorizeRoles(ROLES.SERVICE_CENTER),
  requireBusinessTenant({ businessTypes: [BUSINESS_TYPES.SERVICE_CENTER] }),
  validate(finalReportSchema),
  serviceRequestController.submitReport
);

module.exports = router;
