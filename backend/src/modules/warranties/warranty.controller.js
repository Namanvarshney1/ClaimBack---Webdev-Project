const { sendSuccess } = require('../../utils/apiResponse');
const warrantyService = require('./warranty.service');

async function createPolicy(req, res, next) {
  try {
    const policy = await warrantyService.createPolicy(
      req.tenant.businessId,
      req.body,
      req.user
    );
    return sendSuccess(res, {
      statusCode: 201,
      message: 'Warranty policy created successfully',
      data: { policy },
    });
  } catch (err) {
    return next(err);
  }
}

async function listPolicies(req, res, next) {
  try {
    const data = await warrantyService.listPolicies(req.user, req.tenant, req.query);
    return sendSuccess(res, {
      statusCode: 200,
      message: 'Warranty policies retrieved successfully',
      data,
    });
  } catch (err) {
    return next(err);
  }
}

async function getPolicyById(req, res, next) {
  try {
    const policy = await warrantyService.getPolicyById(req.user, req.tenant, req.params.id);
    return sendSuccess(res, {
      statusCode: 200,
      message: 'Warranty policy retrieved successfully',
      data: { policy },
    });
  } catch (err) {
    return next(err);
  }
}

async function updatePolicy(req, res, next) {
  try {
    const policy = await warrantyService.updatePolicy(
      req.tenant.businessId,
      req.params.id,
      req.body,
      req.user
    );
    return sendSuccess(res, {
      statusCode: 200,
      message: 'Warranty policy updated (new version created)',
      data: { policy },
    });
  } catch (err) {
    return next(err);
  }
}

async function updatePolicyStatus(req, res, next) {
  try {
    const policy = await warrantyService.updatePolicyStatus(
      req.tenant.businessId,
      req.params.id,
      req.body,
      req.user
    );
    return sendSuccess(res, {
      statusCode: 200,
      message: 'Warranty policy status updated successfully',
      data: { policy },
    });
  } catch (err) {
    return next(err);
  }
}

async function checkEligibility(req, res, next) {
  try {
    const eligibility = await warrantyService.checkEligibility(
      req.user,
      req.tenant,
      req.body
    );
    return sendSuccess(res, {
      statusCode: 200,
      message: 'Warranty eligibility evaluated',
      data: { eligibility },
    });
  } catch (err) {
    return next(err);
  }
}

module.exports = {
  createPolicy,
  listPolicies,
  getPolicyById,
  updatePolicy,
  updatePolicyStatus,
  checkEligibility,
};
