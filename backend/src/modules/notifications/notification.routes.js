const express = require('express');
const { authenticate } = require('../../middleware/auth.middleware');
const { validate } = require('../../middleware/validate.middleware');
const notificationController = require('./notification.controller');
const {
  listNotificationsQuerySchema,
  updatePreferencesSchema,
} = require('./notification.validator');

const router = express.Router();

router.use(authenticate);

router.get(
  '/',
  validate(listNotificationsQuerySchema, 'query'),
  notificationController.listNotifications
);
router.get('/unread-count', notificationController.getUnreadCount);
router.patch('/read-all', notificationController.markAllRead);
router.patch('/:id/read', notificationController.markRead);
router.get('/preferences', notificationController.getPreferences);
router.patch(
  '/preferences',
  validate(updatePreferencesSchema),
  notificationController.updatePreferences
);

module.exports = router;
