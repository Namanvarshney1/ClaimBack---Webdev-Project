const { sendSuccess } = require('../../utils/apiResponse');
const { ROLES } = require('../../config/constants');
const analyticsService = require('./analytics.service');

async function getOverview(req, res, next) {
  try {
    const analytics = await analyticsService.getRoleScopedAnalytics(
      req.user,
      req.tenant,
      req.query
    );
    return sendSuccess(res, { statusCode: 200, data: { analytics } });
  } catch (err) {
    return next(err);
  }
}

async function getTrends(req, res, next) {
  try {
    const trends = await analyticsService.getTrends(req.user, req.tenant, req.query);
    return sendSuccess(res, { statusCode: 200, data: { trends } });
  } catch (err) {
    return next(err);
  }
}

async function getClaims(req, res, next) {
  try {
    const claims = await analyticsService.getClaimsAnalytics(req.user, req.tenant, req.query);
    return sendSuccess(res, { statusCode: 200, data: { claims } });
  } catch (err) {
    return next(err);
  }
}

async function getRegistrations(req, res, next) {
  try {
    const registrations = await analyticsService.getRegistrationsAnalytics(
      req.user,
      req.tenant,
      req.query
    );
    return sendSuccess(res, { statusCode: 200, data: { registrations } });
  } catch (err) {
    return next(err);
  }
}

async function getServices(req, res, next) {
  try {
    const services = await analyticsService.getServicesAnalytics(req.user, req.tenant, req.query);
    return sendSuccess(res, { statusCode: 200, data: { services } });
  } catch (err) {
    return next(err);
  }
}

async function getBusinesses(req, res, next) {
  try {
    const platform = await analyticsService.getBusinessesAnalytics(req.user, req.query);
    return sendSuccess(res, { statusCode: 200, data: { platform } });
  } catch (err) {
    return next(err);
  }
}

function getForRole(expectedRole) {
  return async (req, res, next) => {
    try {
      const analytics = await analyticsService.getRoleScopedAnalytics(
        req.user,
        req.tenant,
        req.query,
        expectedRole
      );
      return sendSuccess(res, { statusCode: 200, data: { analytics } });
    } catch (err) {
      return next(err);
    }
  };
}

module.exports = {
  getOverview,
  getTrends,
  getClaims,
  getRegistrations,
  getServices,
  getBusinesses,
  getCustomer: getForRole(ROLES.CUSTOMER),
  getManufacturer: getForRole(ROLES.MANUFACTURER),
  getRetailer: getForRole(ROLES.RETAILER),
  getServiceCenter: getForRole(ROLES.SERVICE_CENTER),
  getPlatform: getForRole(ROLES.SUPER_ADMIN),
};
