const express = require('express');
const { authenticate } = require('../../middleware/auth.middleware');
const { authorizeRoles } = require('../../middleware/rbac.middleware');
const { validate } = require('../../middleware/validate.middleware');
const { ROLES } = require('../../config/constants');
const jobController = require('./job.controller');
const { runJobSchema, updateJobConfigSchema } = require('./job.validator');

const router = express.Router();

router.use(authenticate, authorizeRoles(ROLES.SUPER_ADMIN));

router.get('/', jobController.listJobs);
router.get('/:id', jobController.getJobById);
router.post('/:id/run', validate(runJobSchema), jobController.runJobNow);
router.patch('/:id/config', validate(updateJobConfigSchema), jobController.updateJobConfig);

module.exports = router;
