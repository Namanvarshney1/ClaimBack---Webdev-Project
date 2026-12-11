const { sendSuccess } = require('../../utils/apiResponse');
const userService = require('./user.service');

async function getMyProfile(req, res, next) {
  try {
    const profile = await userService.getProfile(req.user.id);
    return sendSuccess(res, {
      statusCode: 200,
      message: 'Profile retrieved successfully',
      data: profile,
    });
  } catch (err) {
    return next(err);
  }
}

async function updateMyProfile(req, res, next) {
  try {
    const user = await userService.updateProfile(req.user.id, req.body);
    return sendSuccess(res, {
      statusCode: 200,
      message: 'Profile updated successfully',
      data: { user },
    });
  } catch (err) {
    return next(err);
  }
}

async function listUsers(req, res, next) {
  try {
    const data = await userService.listUsers(req.query);
    return sendSuccess(res, {
      statusCode: 200,
      message: 'Users retrieved successfully',
      data,
    });
  } catch (err) {
    return next(err);
  }
}

async function getUserById(req, res, next) {
  try {
    const data = await userService.getUserById(req.user, req.params.id);
    return sendSuccess(res, {
      statusCode: 200,
      message: 'User retrieved successfully',
      data,
    });
  } catch (err) {
    return next(err);
  }
}

async function updateUserStatus(req, res, next) {
  try {
    const user = await userService.updateUserStatus(req.user, req.params.id, req.body);
    return sendSuccess(res, {
      statusCode: 200,
      message: 'User account status updated successfully',
      data: { user },
    });
  } catch (err) {
    return next(err);
  }
}

module.exports = {
  getMyProfile,
  updateMyProfile,
  listUsers,
  getUserById,
  updateUserStatus,
};
