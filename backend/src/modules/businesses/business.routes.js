const express = require('express');
const { authenticate } = require('../../middleware/auth.middleware');
const { authorizeRoles } = require('../../middleware/rbac.middleware');
const { requireTenantAccess } = require('../../middleware/tenant.middleware');
const { validate } = require('../../middleware/validate.middleware');
const { ROLES } = require('../../config/constants');
const businessController = require('./business.controller');
const {
  createBusinessSchema,
  updateBusinessSchema,
  updateBusinessStatusSchema,
  listBusinessesQuerySchema,
  createInvitationSchema,
  createRelationshipSchema,
} = require('./business.validator');

const router = express.Router();

router.use(authenticate);

router.post(
  '/',
  authorizeRoles(
    ROLES.SUPER_ADMIN,
    ROLES.MANUFACTURER,
    ROLES.RETAILER,
    ROLES.SERVICE_CENTER
  ),
  validate(createBusinessSchema),
  businessController.createBusiness
);

router.get(
  '/',
  validate(listBusinessesQuerySchema, 'query'),
  businessController.listBusinesses
);

router.get(
  '/:id',
  requireTenantAccess({ paramName: 'id', allowSuspendedRead: true }),
  businessController.getBusinessById
);

router.patch(
  '/:id',
  requireTenantAccess({ paramName: 'id', adminOnly: true }),
  validate(updateBusinessSchema),
  businessController.updateBusiness
);

router.patch(
  '/:id/status',
  authorizeRoles(ROLES.SUPER_ADMIN),
  validate(updateBusinessStatusSchema),
  businessController.updateBusinessStatus
);

router.get(
  '/:id/members',
  requireTenantAccess({ paramName: 'id' }),
  businessController.listMembers
);

router.get(
  '/:id/invitations',
  requireTenantAccess({ paramName: 'id', adminOnly: true }),
  businessController.listInvitations
);

router.post(
  '/:id/invitations',
  requireTenantAccess({ paramName: 'id', adminOnly: true }),
  validate(createInvitationSchema),
  businessController.createInvitation
);

router.get(
  '/:id/relationships',
  requireTenantAccess({ paramName: 'id' }),
  businessController.listRelationships
);

router.post(
  '/:id/relationships',
  requireTenantAccess({ paramName: 'id', adminOnly: true }),
  validate(createRelationshipSchema),
  businessController.createRelationship
);

module.exports = router;
