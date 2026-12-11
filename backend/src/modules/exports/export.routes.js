const express = require('express');
const { authenticate } = require('../../middleware/auth.middleware');
const { attachUserMemberships } = require('../../middleware/tenant.middleware');
const { exportRateLimiter } = require('../../middleware/rateLimit.middleware');
const { validate } = require('../../middleware/validate.middleware');
const exportController = require('./export.controller');
const { exportParamsSchema, exportQuerySchema } = require('./export.validator');

const router = express.Router();

router.use(authenticate, attachUserMemberships, exportRateLimiter);

router.get(
  '/:resource',
  validate(exportParamsSchema, 'params'),
  validate(exportQuerySchema, 'query'),
  exportController.downloadCsvExport
);

module.exports = router;
