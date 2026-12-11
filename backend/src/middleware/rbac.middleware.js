const { ForbiddenError, AuthenticationError } = require('../utils/AppError');
const auditLogService = require('../modules/auditLogs/auditLog.service');

function authorizeRoles(...allowedRoles) {
  return (req, res, next) => {
    if (!req.user) {
      return next(new AuthenticationError('Authentication required'));
    }
    if (!allowedRoles.includes(req.user.role)) {
      auditLogService.recordAudit({
        actor: req.user,
        businessId: req.tenant?.businessId || null,
        action: 'AUTHORIZATION_DENIED',
        entityType: 'Route',
        entityId: req.originalUrl,
        description: `Role ${req.user.role} blocked on ${req.method} ${req.originalUrl}`,
        metadata: { allowedRoles },
      });
      return next(new ForbiddenError('You do not have permission to perform this action'));
    }
    return next();
  };
}

module.exports = {
  authorizeRoles,
};
