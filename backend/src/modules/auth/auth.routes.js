const express = require('express');
const { authenticate } = require('../../middleware/auth.middleware');
const { attachUserMemberships } = require('../../middleware/tenant.middleware');
const { validate } = require('../../middleware/validate.middleware');
const { authRateLimiter } = require('../../middleware/rateLimit.middleware');
const authController = require('./auth.controller');
const {
  registerSchema,
  loginSchema,
  forgotPasswordSchema,
  resetPasswordSchema,
  changePasswordSchema,
} = require('./auth.validator');

const router = express.Router();

router.post('/register', authRateLimiter, validate(registerSchema), authController.register);
router.post('/login', authRateLimiter, validate(loginSchema), authController.login);
router.post('/logout', authController.logout);
router.post('/refresh', authController.refresh);
router.post('/forgot-password', authRateLimiter, validate(forgotPasswordSchema), authController.forgotPassword);
router.post('/reset-password', authRateLimiter, validate(resetPasswordSchema), authController.resetPassword);

router.get('/me', authenticate, attachUserMemberships, authController.me);
router.patch('/change-password', authenticate, validate(changePasswordSchema), authController.changePassword);

module.exports = router;
