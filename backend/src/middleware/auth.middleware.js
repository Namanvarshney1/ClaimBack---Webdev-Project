const { verifyAccessToken } = require('../utils/jwt');
const { userRepository } = require('../repositories');
const { ACCOUNT_STATUSES } = require('../config/constants');
const { AuthenticationError, ForbiddenError } = require('../utils/AppError');
const { sanitizeUser } = require('../utils/sanitize');

async function authenticate(req, res, next) {
  try {
    const authHeader = req.headers.authorization || '';
    if (!authHeader.startsWith('Bearer ')) {
      throw new AuthenticationError('Authentication token is required');
    }

    const token = authHeader.slice(7).trim();
    if (!token) {
      throw new AuthenticationError('Authentication token is required');
    }

    let decoded;
    try {
      decoded = verifyAccessToken(token);
    } catch (err) {
      if (err.name === 'TokenExpiredError') {
        throw new AuthenticationError('Authentication token has expired');
      }
      throw new AuthenticationError('Invalid authentication token');
    }

    const user = await userRepository.findById(decoded.sub);
    if (!user) {
      throw new AuthenticationError('User account no longer exists');
    }

    if (user.accountStatus === ACCOUNT_STATUSES.SUSPENDED) {
      throw new ForbiddenError('Your account has been suspended. Contact support.');
    }
    if (user.accountStatus === ACCOUNT_STATUSES.DEACTIVATED) {
      throw new ForbiddenError('Your account has been deactivated.');
    }
    if (user.accountStatus !== ACCOUNT_STATUSES.ACTIVE) {
      throw new ForbiddenError(`Account access is restricted (${user.accountStatus}).`);
    }

    req.user = sanitizeUser(user);
    req.auth = {
      userId: user.id,
      role: user.role,
    };
    return next();
  } catch (err) {
    return next(err);
  }
}

module.exports = {
  authenticate,
};
