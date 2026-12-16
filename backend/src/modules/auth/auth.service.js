const env = require('../../config/env');
const {
  ROLES,
  ACCOUNT_STATUSES,
  MEMBERSHIP_STATUSES,
} = require('../../config/constants');
const {
  userRepository,
  membershipRepository,
  businessRepository,
  tokenRepository,
} = require('../../repositories');
const { hashPassword, comparePassword } = require('../../utils/password');
const {
  signAccessToken,
  signRefreshToken,
  verifyRefreshToken,
  hashToken,
  generateOpaqueToken,
} = require('../../utils/jwt');
const { sanitizeUser, sanitizeMembership, normalizeEmail } = require('../../utils/sanitize');
const auditLogService = require('../auditLogs/auditLog.service');
const {
  ConflictError,
  AuthenticationError,
  ForbiddenError,
  ValidationError,
} = require('../../utils/AppError');

const REFRESH_TTL_MS = 7 * 24 * 60 * 60 * 1000;
const RESET_TTL_MS = 60 * 60 * 1000;

async function buildSessionContext(user) {
  const rawMemberships = await membershipRepository.findByUserId(user.id);
  const memberships = [];

  for (const m of rawMemberships) {
    if (m.membershipStatus === MEMBERSHIP_STATUSES.ACTIVE) {
      const biz = await businessRepository.findById(m.businessId);
      if (biz) {
        memberships.push(sanitizeMembership(m, biz));
      }
    }
  }

  return {
    user: sanitizeUser(user),
    memberships,
    activeBusiness: memberships.length > 0 ? memberships[0].business : null,
  };
}

async function issueTokensForUser(user) {
  const accessToken = signAccessToken({
    sub: user.id,
    role: user.role,
  });

  const refreshToken = signRefreshToken({
    sub: user.id,
  });

  await tokenRepository.create({
    userId: user.id,
    tokenType: 'refresh',
    tokenHash: hashToken(refreshToken),
    expiresAt: new Date(Date.now() + REFRESH_TTL_MS),
  });

  return { accessToken, refreshToken };
}

function assertAccountActive(user) {
  if (user.accountStatus === ACCOUNT_STATUSES.SUSPENDED) {
    throw new ForbiddenError('Your account has been suspended. Please contact support.');
  }
  if (user.accountStatus === ACCOUNT_STATUSES.DEACTIVATED) {
    throw new ForbiddenError('Your account has been deactivated.');
  }
  if (user.accountStatus === ACCOUNT_STATUSES.PENDING_VERIFICATION) {
    throw new ForbiddenError('Your account is pending verification.');
  }
}

async function registerCustomer({ fullName, email, password, phone }) {
  const normalized = normalizeEmail(email);
  const existing = await userRepository.findByEmail(normalized);
  if (existing) {
    throw new ConflictError('An account with this email address already exists', [
      { field: 'email', message: 'Email address is already registered' },
    ]);
  }

  const passwordHash = await hashPassword(password);
  const user = await userRepository.create({
    fullName: fullName.trim(),
    email: normalized,
    passwordHash,
    phone: phone ? phone.trim() : '',
    role: ROLES.CUSTOMER,
    accountStatus: ACCOUNT_STATUSES.ACTIVE,
    emailVerified: true,
    lastLoginAt: new Date(),
  });

  const tokens = await issueTokensForUser(user);
  const context = await buildSessionContext(user);

  await auditLogService.recordAudit({
    actor: user,
    businessId: context.activeBusiness?.id || null,
    action: 'AUTH_TOKEN_REFRESHED',
    entityType: 'AuthSession',
    entityId: user.id,
    description: `Access session refreshed with token rotation (${user.email})`,
  });

  return {
    ...context,
    accessToken: tokens.accessToken,
    refreshToken: tokens.refreshToken,
  };
}

async function login({ email, password }) {
  const normalized = normalizeEmail(email);
  const user = await userRepository.findByEmail(normalized);

  if (!user) {
    await auditLogService.recordAudit({
      actorRole: 'anonymous',
      action: 'AUTH_LOGIN_FAILED',
      entityType: 'AuthSession',
      description: `Failed login attempt for unknown email (${normalized})`,
      metadata: { email: normalized, reason: 'user_not_found' },
    });
    throw new AuthenticationError('Invalid email or password');
  }

  const passwordMatches = await comparePassword(password, user.passwordHash);
  if (!passwordMatches) {
    await auditLogService.recordAudit({
      actor: user,
      action: 'AUTH_LOGIN_FAILED',
      entityType: 'AuthSession',
      entityId: user.id,
      description: `Failed login attempt for ${user.email}`,
      metadata: { reason: 'invalid_password' },
    });
    throw new AuthenticationError('Invalid email or password');
  }

  assertAccountActive(user);

  const updatedUser = await userRepository.updateById(user.id, {
    lastLoginAt: new Date(),
  });

  const tokens = await issueTokensForUser(updatedUser);
  const context = await buildSessionContext(updatedUser);

  await auditLogService.recordAudit({
    actor: updatedUser,
    businessId: context.activeBusiness?.id || null,
    action: 'AUTH_LOGIN_SUCCESS',
    entityType: 'AuthSession',
    entityId: updatedUser.id,
    description: `User signed in (${updatedUser.email})`,
  });

  return {
    ...context,
    accessToken: tokens.accessToken,
    refreshToken: tokens.refreshToken,
  };
}

async function refreshSession(rawRefreshToken) {
  if (!rawRefreshToken) {
    throw new AuthenticationError('Refresh token is required');
  }

  let decoded;
  try {
    decoded = verifyRefreshToken(rawRefreshToken);
  } catch (err) {
    throw new AuthenticationError('Invalid or expired refresh token');
  }

  const tokenHash = hashToken(rawRefreshToken);
  const storedToken = await tokenRepository.findActiveByHash(tokenHash, 'refresh');
  if (!storedToken) {
    throw new AuthenticationError('Session has been invalidated or expired');
  }

  const user = await userRepository.findById(decoded.sub);
  if (!user) {
    throw new AuthenticationError('User account no longer exists');
  }

  assertAccountActive(user);

  // Rotate refresh token
  await tokenRepository.revokeByHash(tokenHash);
  const tokens = await issueTokensForUser(user);
  const context = await buildSessionContext(user);

  await auditLogService.recordAudit({
    actor: user,
    businessId: context.activeBusiness?.id || null,
    action: 'AUTH_TOKEN_REFRESHED',
    entityType: 'AuthSession',
    entityId: user.id,
    description: `Access session refreshed with token rotation (${user.email})`,
  });

  return {
    ...context,
    accessToken: tokens.accessToken,
    refreshToken: tokens.refreshToken,
  };
}

async function logout(rawRefreshToken) {
  if (rawRefreshToken) {
    const tokenHash = hashToken(rawRefreshToken);
    const stored = await tokenRepository.findActiveByHash(tokenHash, 'refresh');
    await tokenRepository.revokeByHash(tokenHash);
    await auditLogService.recordAudit({
      actorId: stored?.userId || null,
      actorRole: stored ? 'authenticated' : 'system',
      action: 'AUTH_LOGOUT',
      entityType: 'SessionToken',
      entityId: stored?.id || null,
      description: 'Refresh session revoked on logout',
    });
  }
}

async function forgotPassword({ email }) {
  const normalized = normalizeEmail(email);
  const user = await userRepository.findByEmail(normalized);

  if (!user) {
    return {
      accepted: true,
      resetTokenPreview: null,
    };
  }

  const rawResetToken = generateOpaqueToken(24);
  await tokenRepository.create({
    userId: user.id,
    tokenType: 'password_reset',
    tokenHash: hashToken(rawResetToken),
    expiresAt: new Date(Date.now() + RESET_TTL_MS),
  });

  // Only expose preview token in non-production environments when no mail provider is attached
  return {
    accepted: true,
    resetTokenPreview: env.NODE_ENV !== 'production' ? rawResetToken : null,
  };
}

async function resetPassword({ token, newPassword }) {
  const tokenHash = hashToken(token);
  const storedToken = await tokenRepository.findActiveByHash(tokenHash, 'password_reset');
  if (!storedToken) {
    throw new ValidationError('Invalid or expired password reset token', [
      { field: 'token', message: 'Reset token is invalid or has expired' },
    ], 400);
  }

  const user = await userRepository.findById(storedToken.userId);
  if (!user) {
    throw new AuthenticationError('User account not found');
  }

  assertAccountActive(user);

  const passwordHash = await hashPassword(newPassword);
  await userRepository.updateById(user.id, { passwordHash });
  await tokenRepository.markUsedByHash(tokenHash);
  await tokenRepository.revokeAllForUser(user.id, 'refresh');

  await auditLogService.recordAudit({
    actor: user,
    action: 'AUTH_PASSWORD_RESET',
    entityType: 'User',
    entityId: user.id,
    description: 'Password reset via verification token and existing refresh sessions revoked',
  });
}

async function changePassword(userId, { currentPassword, newPassword }) {
  const user = await userRepository.findById(userId);
  if (!user) {
    throw new AuthenticationError('User account not found');
  }

  const matches = await comparePassword(currentPassword, user.passwordHash);
  if (!matches) {
    throw new ValidationError('Current password is incorrect', [
      { field: 'currentPassword', message: 'Current password is incorrect' },
    ], 400);
  }

  if (currentPassword === newPassword) {
    throw new ValidationError('New password must be different from current password', [
      { field: 'newPassword', message: 'New password must differ from your current password' },
    ], 422);
  }

  const passwordHash = await hashPassword(newPassword);
  await userRepository.updateById(user.id, { passwordHash });
  await tokenRepository.revokeAllForUser(user.id, 'refresh');

  await auditLogService.recordAudit({
    actor: user,
    action: 'AUTH_PASSWORD_CHANGED',
    entityType: 'User',
    entityId: user.id,
    description: 'User updated account password and active refresh sessions were revoked',
  });
}

module.exports = {
  registerCustomer,
  login,
  refreshSession,
  logout,
  forgotPassword,
  resetPassword,
  changePassword,
  buildSessionContext,
};
