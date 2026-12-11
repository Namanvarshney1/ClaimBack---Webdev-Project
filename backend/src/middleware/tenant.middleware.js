const { membershipRepository, businessRepository } = require('../repositories');
const {
  ROLES,
  MEMBERSHIP_STATUSES,
  MEMBERSHIP_ROLES,
  BUSINESS_STATUSES,
} = require('../config/constants');
const { ForbiddenError, NotFoundError, AuthenticationError } = require('../utils/AppError');
const { sanitizeBusiness, sanitizeMembership } = require('../utils/sanitize');

/**
 * Derives tenant/business context from the authenticated user's verified memberships.
 * Never trusts a client-supplied business ID unless the user holds an active membership
 * in that business (or is a Super Admin).
 */
async function attachUserMemberships(req, res, next) {
  try {
    if (!req.user) {
      throw new AuthenticationError('Authentication required');
    }

    const rawMemberships = await membershipRepository.findByUserId(req.user.id);
    const activeMemberships = [];

    for (const m of rawMemberships) {
      if (m.membershipStatus === MEMBERSHIP_STATUSES.ACTIVE) {
        const biz = await businessRepository.findById(m.businessId);
        if (biz) {
          activeMemberships.push(sanitizeMembership(m, biz));
        }
      }
    }

    req.memberships = activeMemberships;

    const requestedBusinessId = req.headers['x-business-id']
      ? String(req.headers['x-business-id']).trim()
      : null;

    if (requestedBusinessId) {
      if (req.user.role === ROLES.SUPER_ADMIN) {
        const biz = await businessRepository.findById(requestedBusinessId);
        if (!biz) {
          throw new NotFoundError('Requested business workspace not found');
        }
        req.tenant = {
          businessId: biz.id,
          business: sanitizeBusiness(biz),
          membership: null,
          isSuperAdminOverride: true,
        };
      } else {
        const matched = activeMemberships.find(
          (m) => m.businessId === requestedBusinessId
        );
        if (!matched) {
          throw new ForbiddenError('Access denied for the requested business workspace');
        }
        req.tenant = {
          businessId: matched.businessId,
          business: matched.business,
          membership: matched,
          isSuperAdminOverride: false,
        };
      }
    } else if (activeMemberships.length > 0) {
      const primary = activeMemberships[0];
      req.tenant = {
        businessId: primary.businessId,
        business: primary.business,
        membership: primary,
        isSuperAdminOverride: false,
      };
    } else {
      req.tenant = null;
    }

    return next();
  } catch (err) {
    return next(err);
  }
}

/**
 * Enforces tenant access against a specific business ID in route params (`:id` or `:businessId`).
 */
function requireTenantAccess({ paramName = 'id', adminOnly = false, allowSuspendedRead = false } = {}) {
  return async (req, res, next) => {
    try {
      if (!req.user) {
        throw new AuthenticationError('Authentication required');
      }

      const businessId = req.params[paramName] || req.params.businessId || req.params.id;
      if (!businessId) {
        throw new NotFoundError('Business workspace identifier is required');
      }

      const business = await businessRepository.findById(businessId);
      if (!business) {
        throw new NotFoundError('Business workspace not found');
      }

      if (req.user.role === ROLES.SUPER_ADMIN) {
        req.tenant = {
          businessId: business.id,
          business: sanitizeBusiness(business),
          membership: null,
          isSuperAdminOverride: true,
        };
        return next();
      }

      if (req.user.role === ROLES.CUSTOMER) {
        throw new ForbiddenError('Business workspace access requires a business role');
      }

      const membership = await membershipRepository.findByUserAndBusiness(
        req.user.id,
        businessId
      );

      if (!membership || membership.membershipStatus !== MEMBERSHIP_STATUSES.ACTIVE) {
        throw new ForbiddenError('You do not have active membership in this business workspace');
      }

      if (!allowSuspendedRead && (business.status === BUSINESS_STATUSES.SUSPENDED || business.status === BUSINESS_STATUSES.DEACTIVATED)) {
        throw new ForbiddenError(`Business workspace is currently ${business.status}`);
      }

      if (adminOnly && membership.role !== MEMBERSHIP_ROLES.ADMIN) {
        throw new ForbiddenError('Business Admin role is required for this operation');
      }

      req.tenant = {
        businessId: business.id,
        business: sanitizeBusiness(business),
        membership: sanitizeMembership(membership, business),
        isSuperAdminOverride: false,
      };

      return next();
    } catch (err) {
      return next(err);
    }
  };
}

function requireBusinessTenant({ businessTypes = [], requireActiveBusiness = true } = {}) {
  return (req, res, next) => {
    if (!req.user) {
      return next(new AuthenticationError('Authentication required'));
    }
    if (!req.tenant || !req.tenant.business) {
      return next(new ForbiddenError('An active business workspace membership is required'));
    }
    if (
      businessTypes.length > 0 &&
      !businessTypes.includes(req.tenant.business.businessType)
    ) {
      return next(
        new ForbiddenError(`Operation requires a ${businessTypes.join(' or ')} workspace`)
      );
    }
    if (
      requireActiveBusiness &&
      req.tenant.business.status !== BUSINESS_STATUSES.ACTIVE
    ) {
      return next(
        new ForbiddenError(`Business workspace is currently ${req.tenant.business.status}`)
      );
    }
    return next();
  };
}

module.exports = {
  attachUserMemberships,
  requireTenantAccess,
  requireBusinessTenant,
};
