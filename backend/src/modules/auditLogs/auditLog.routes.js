const express = require('express');
const { authenticate } = require('../../middleware/auth.middleware');
const { authorizeRoles } = require('../../middleware/rbac.middleware');
const { attachUserMemberships } = require('../../middleware/tenant.middleware');
const { validate } = require('../../middleware/validate.middleware');
const { ROLES } = require('../../config/constants');
const auditLogController = require('./auditLog.controller');
const { listAuditLogsQuerySchema } = require('./auditLog.validator');

const router = express.Router();

// Strictly read-only: NO POST, PATCH, PUT, or DELETE routes (FR-AUDIT-03)
router.use(
  authenticate,
  attachUserMemberships,
  authorizeRoles(
    ROLES.SUPER_ADMIN,
    ROLES.MANUFACTURER,
    ROLES.RETAILER,
    ROLES.SERVICE_CENTER
  )
);

router.get('/', validate(listAuditLogsQuerySchema, 'query'), auditLogController.listAuditLogs);
router.get('/:id', auditLogController.getAuditLogById);

module.exports = router;
