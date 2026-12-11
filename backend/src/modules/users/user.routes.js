const express = require('express');
const { authenticate } = require('../../middleware/auth.middleware');
const { authorizeRoles } = require('../../middleware/rbac.middleware');
const { validate } = require('../../middleware/validate.middleware');
const { ROLES } = require('../../config/constants');
const userController = require('./user.controller');
const {
  updateProfileSchema,
  listUsersQuerySchema,
  updateUserStatusSchema,
} = require('./user.validator');

const router = express.Router();

router.use(authenticate);

router.get('/me', userController.getMyProfile);
router.patch('/me', validate(updateProfileSchema), userController.updateMyProfile);

router.get(
  '/',
  authorizeRoles(ROLES.SUPER_ADMIN),
  validate(listUsersQuerySchema, 'query'),
  userController.listUsers
);
router.get('/:id', userController.getUserById);
router.patch(
  '/:id/status',
  authorizeRoles(ROLES.SUPER_ADMIN),
  validate(updateUserStatusSchema),
  userController.updateUserStatus
);

module.exports = router;
