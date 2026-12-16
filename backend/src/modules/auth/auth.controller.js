const env = require('../../config/env');
const { REFRESH_COOKIE_NAME } = require('../../config/constants');
const { sendSuccess } = require('../../utils/apiResponse');
const authService = require('./auth.service');

function setRefreshCookie(res, refreshToken, rememberMe = true) {
  const options = {
    httpOnly: true,
    secure: env.COOKIE_SECURE,
    sameSite: env.COOKIE_SAME_SITE,
    path: '/api/v1/auth',
  };
  if (rememberMe) {
    options.maxAge = 7 * 24 * 60 * 60 * 1000;
  }
  res.cookie(REFRESH_COOKIE_NAME, refreshToken, options);
}

function clearRefreshCookie(res) {
  res.clearCookie(REFRESH_COOKIE_NAME, {
    httpOnly: true,
    secure: env.COOKIE_SECURE,
    sameSite: env.COOKIE_SAME_SITE,
    path: '/api/v1/auth',
  });
}

async function register(req, res, next) {
  try {
    const result = await authService.registerCustomer(req.body);
    setRefreshCookie(res, result.refreshToken, true);

    return sendSuccess(res, {
      statusCode: 201,
      message: 'Account registered successfully',
      data: {
        user: result.user,
        memberships: result.memberships,
        activeBusiness: result.activeBusiness,
        accessToken: result.accessToken,
      },
    });
  } catch (err) {
    return next(err);
  }
}

async function login(req, res, next) {
  try {
    const result = await authService.login(req.body);
    setRefreshCookie(res, result.refreshToken, req.body.rememberMe);

    return sendSuccess(res, {
      statusCode: 200,
      message: 'Signed in successfully',
      data: {
        user: result.user,
        memberships: result.memberships,
        activeBusiness: result.activeBusiness,
        accessToken: result.accessToken,
      },
    });
  } catch (err) {
    return next(err);
  }
}

async function refresh(req, res, next) {
  try {
    const rawRefreshToken = req.cookies?.[REFRESH_COOKIE_NAME] || req.body?.refreshToken;
    const result = await authService.refreshSession(rawRefreshToken);
    setRefreshCookie(res, result.refreshToken, true);

    return sendSuccess(res, {
      statusCode: 200,
      message: 'Session refreshed successfully',
      data: {
        user: result.user,
        memberships: result.memberships,
        activeBusiness: result.activeBusiness,
        accessToken: result.accessToken,
      },
    });
  } catch (err) {
    clearRefreshCookie(res);
    return next(err);
  }
}

async function logout(req, res, next) {
  try {
    const rawRefreshToken =
      req.cookies?.[REFRESH_COOKIE_NAME] || req.body?.refreshToken || null;
    await authService.logout(rawRefreshToken);
    clearRefreshCookie(res);

    return sendSuccess(res, {
      statusCode: 200,
      message: 'Signed out successfully',
    });
  } catch (err) {
    return next(err);
  }
}

async function forgotPassword(req, res, next) {
  try {
    const result = await authService.forgotPassword(req.body);
    const data = result.resetTokenPreview
      ? { resetTokenPreview: result.resetTokenPreview }
      : null;

    return sendSuccess(res, {
      statusCode: 200,
      message: 'If an account matches that email, password reset instructions have been generated.',
      data,
    });
  } catch (err) {
    return next(err);
  }
}

async function resetPassword(req, res, next) {
  try {
    await authService.resetPassword(req.body);
    clearRefreshCookie(res);

    return sendSuccess(res, {
      statusCode: 200,
      message: 'Password has been reset successfully. Please sign in with your new password.',
    });
  } catch (err) {
    return next(err);
  }
}

async function me(req, res, next) {
  try {
    return sendSuccess(res, {
      statusCode: 200,
      message: 'Authenticated user retrieved',
      data: {
        user: req.user,
        memberships: req.memberships || [],
        activeBusiness: req.tenant?.business || null,
      },
    });
  } catch (err) {
    return next(err);
  }
}

async function changePassword(req, res, next) {
  try {
    await authService.changePassword(req.user.id, req.body);

    return sendSuccess(res, {
      statusCode: 200,
      message: 'Password updated successfully',
    });
  } catch (err) {
    return next(err);
  }
}

module.exports = {
  register,
  login,
  refresh,
  logout,
  forgotPassword,
  resetPassword,
  me,
  changePassword,
};
