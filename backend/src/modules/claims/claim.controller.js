const { sendSuccess } = require('../../utils/apiResponse');
const claimService = require('./claim.service');

async function submitClaim(req, res, next) {
  try {
    const claim = await claimService.submitClaim(req.user, req.tenant, req.body);
    return sendSuccess(res, {
      statusCode: 201,
      message: 'Claim submitted successfully',
      data: { claim },
    });
  } catch (err) {
    return next(err);
  }
}

async function listClaims(req, res, next) {
  try {
    const data = await claimService.listClaims(req.user, req.tenant, req.query);
    return sendSuccess(res, {
      statusCode: 200,
      message: 'Claims retrieved successfully',
      data,
    });
  } catch (err) {
    return next(err);
  }
}

async function getClaimById(req, res, next) {
  try {
    const claim = await claimService.getClaimById(req.user, req.tenant, req.params.id);
    return sendSuccess(res, {
      statusCode: 200,
      message: 'Claim retrieved successfully',
      data: { claim },
    });
  } catch (err) {
    return next(err);
  }
}

async function updateClaimStatus(req, res, next) {
  try {
    const claim = await claimService.updateClaimStatus(
      req.user,
      req.tenant,
      req.params.id,
      req.body
    );
    return sendSuccess(res, {
      statusCode: 200,
      message: `Claim status updated to ${claim.status}`,
      data: { claim },
    });
  } catch (err) {
    return next(err);
  }
}

async function reviewClaim(req, res, next) {
  try {
    const claim = await claimService.reviewClaim(
      req.user,
      req.tenant,
      req.params.id,
      req.body
    );
    return sendSuccess(res, {
      statusCode: 200,
      message: `Claim ${req.body.decision.toLowerCase()} successfully`,
      data: { claim },
    });
  } catch (err) {
    return next(err);
  }
}

async function requestInformation(req, res, next) {
  try {
    const claim = await claimService.requestInformation(
      req.user,
      req.tenant,
      req.params.id,
      req.body
    );
    return sendSuccess(res, {
      statusCode: 200,
      message: 'Additional information requested',
      data: { claim },
    });
  } catch (err) {
    return next(err);
  }
}

async function respond(req, res, next) {
  try {
    const claim = await claimService.respondToInformationRequest(
      req.user,
      req.params.id,
      req.body
    );
    return sendSuccess(res, {
      statusCode: 200,
      message: 'Response submitted and claim returned to review',
      data: { claim },
    });
  } catch (err) {
    return next(err);
  }
}

async function cancelClaim(req, res, next) {
  try {
    const claim = await claimService.cancelClaim(req.user, req.params.id, req.body);
    return sendSuccess(res, {
      statusCode: 200,
      message: 'Claim cancelled successfully',
      data: { claim },
    });
  } catch (err) {
    return next(err);
  }
}

async function getActivities(req, res, next) {
  try {
    const activities = await claimService.getClaimActivities(
      req.user,
      req.tenant,
      req.params.id
    );
    return sendSuccess(res, {
      statusCode: 200,
      message: 'Claim activities retrieved',
      data: { activities },
    });
  } catch (err) {
    return next(err);
  }
}

module.exports = {
  submitClaim,
  listClaims,
  getClaimById,
  updateClaimStatus,
  reviewClaim,
  requestInformation,
  respond,
  cancelClaim,
  getActivities,
};
