const { sendSuccess } = require('../../utils/apiResponse');
const businessService = require('./business.service');

async function createBusiness(req, res, next) {
  try {
    const business = await businessService.createBusiness(req.user, req.body);
    return sendSuccess(res, {
      statusCode: 201,
      message: 'Business workspace created successfully',
      data: { business },
    });
  } catch (err) {
    return next(err);
  }
}

async function listBusinesses(req, res, next) {
  try {
    const data = await businessService.listBusinesses(req.user, req.query);
    return sendSuccess(res, {
      statusCode: 200,
      message: 'Businesses retrieved successfully',
      data,
    });
  } catch (err) {
    return next(err);
  }
}

async function getBusinessById(req, res, next) {
  try {
    const data = await businessService.getBusinessDetails(req.tenant);
    return sendSuccess(res, {
      statusCode: 200,
      message: 'Business details retrieved successfully',
      data,
    });
  } catch (err) {
    return next(err);
  }
}

async function updateBusiness(req, res, next) {
  try {
    const business = await businessService.updateBusiness(
      req.tenant.businessId,
      req.body,
      req.user
    );
    return sendSuccess(res, {
      statusCode: 200,
      message: 'Business profile updated successfully',
      data: { business },
    });
  } catch (err) {
    return next(err);
  }
}

async function updateBusinessStatus(req, res, next) {
  try {
    const business = await businessService.updateBusinessStatus(
      req.params.id,
      req.body,
      req.user
    );
    return sendSuccess(res, {
      statusCode: 200,
      message: 'Business status updated successfully',
      data: { business },
    });
  } catch (err) {
    return next(err);
  }
}

async function listMembers(req, res, next) {
  try {
    const members = await businessService.listBusinessMembers(req.tenant.businessId);
    return sendSuccess(res, {
      statusCode: 200,
      message: 'Business members retrieved successfully',
      data: { members },
    });
  } catch (err) {
    return next(err);
  }
}

async function createInvitation(req, res, next) {
  try {
    const result = await businessService.inviteMember(
      req.user,
      req.tenant.businessId,
      req.body
    );
    return sendSuccess(res, {
      statusCode: 201,
      message: 'Invitation created successfully',
      data: result,
    });
  } catch (err) {
    return next(err);
  }
}

async function listInvitations(req, res, next) {
  try {
    const invitations = await businessService.listBusinessInvitations(req.tenant.businessId);
    return sendSuccess(res, {
      statusCode: 200,
      message: 'Business invitations retrieved successfully',
      data: { invitations },
    });
  } catch (err) {
    return next(err);
  }
}

async function acceptInvitation(req, res, next) {
  try {
    const membership = await businessService.acceptInvitation(req.user, req.body);
    return sendSuccess(res, {
      statusCode: 200,
      message: 'Invitation accepted and workspace membership activated',
      data: { membership },
    });
  } catch (err) {
    return next(err);
  }
}

async function updateMembership(req, res, next) {
  try {
    const membership = await businessService.updateMembership(
      req.user,
      req.params.id,
      req.body
    );
    return sendSuccess(res, {
      statusCode: 200,
      message: 'Membership updated successfully',
      data: { membership },
    });
  } catch (err) {
    return next(err);
  }
}

async function revokeMembership(req, res, next) {
  try {
    const membership = await businessService.revokeMembership(req.user, req.params.id);
    return sendSuccess(res, {
      statusCode: 200,
      message: 'Membership revoked successfully',
      data: { membership },
    });
  } catch (err) {
    return next(err);
  }
}

async function listRelationships(req, res, next) {
  try {
    const relationships = await businessService.listBusinessRelationships(req.tenant.businessId);
    return sendSuccess(res, {
      statusCode: 200,
      message: 'Business relationships retrieved successfully',
      data: { relationships },
    });
  } catch (err) {
    return next(err);
  }
}

async function createRelationship(req, res, next) {
  try {
    const relationship = await businessService.createBusinessRelationship(
      req.tenant.business,
      req.body,
      req.user
    );
    return sendSuccess(res, {
      statusCode: 201,
      message: 'Business relationship authorized successfully',
      data: { relationship },
    });
  } catch (err) {
    return next(err);
  }
}

async function updateRelationshipStatus(req, res, next) {
  try {
    const relationship = await businessService.updateRelationshipStatus(
      req.user,
      req.params.id,
      req.body
    );
    return sendSuccess(res, {
      statusCode: 200,
      message: 'Business relationship status updated successfully',
      data: { relationship },
    });
  } catch (err) {
    return next(err);
  }
}

module.exports = {
  createBusiness,
  listBusinesses,
  getBusinessById,
  updateBusiness,
  updateBusinessStatus,
  listMembers,
  createInvitation,
  listInvitations,
  acceptInvitation,
  updateMembership,
  revokeMembership,
  listRelationships,
  createRelationship,
  updateRelationshipStatus,
};
