const { sendSuccess } = require('../../utils/apiResponse');
const notificationService = require('./notification.service');

async function listNotifications(req, res, next) {
  try {
    const data = await notificationService.listUserNotifications(req.user.id, req.query);
    return sendSuccess(res, {
      statusCode: 200,
      message: 'Notifications retrieved successfully',
      data,
    });
  } catch (err) {
    return next(err);
  }
}

async function getUnreadCount(req, res, next) {
  try {
    const unreadCount = await notificationService.getUnreadCount(req.user.id);
    return sendSuccess(res, {
      statusCode: 200,
      message: 'Unread count retrieved',
      data: { unreadCount },
    });
  } catch (err) {
    return next(err);
  }
}

async function markRead(req, res, next) {
  try {
    const notification = await notificationService.markAsRead(req.user.id, req.params.id);
    return sendSuccess(res, {
      statusCode: 200,
      message: 'Notification marked as read',
      data: { notification },
    });
  } catch (err) {
    return next(err);
  }
}

async function markAllRead(req, res, next) {
  try {
    const result = await notificationService.markAllAsRead(req.user.id);
    return sendSuccess(res, {
      statusCode: 200,
      message: 'All notifications marked as read',
      data: result,
    });
  } catch (err) {
    return next(err);
  }
}

async function getPreferences(req, res, next) {
  try {
    const preferences = await notificationService.getPreferences(req.user.id);
    return sendSuccess(res, {
      statusCode: 200,
      message: 'Notification preferences retrieved',
      data: { preferences },
    });
  } catch (err) {
    return next(err);
  }
}

async function updatePreferences(req, res, next) {
  try {
    const preferences = await notificationService.updatePreferences(req.user.id, req.body);
    return sendSuccess(res, {
      statusCode: 200,
      message: 'Notification preferences updated',
      data: { preferences },
    });
  } catch (err) {
    return next(err);
  }
}

module.exports = {
  listNotifications,
  getUnreadCount,
  markRead,
  markAllRead,
  getPreferences,
  updatePreferences,
};
