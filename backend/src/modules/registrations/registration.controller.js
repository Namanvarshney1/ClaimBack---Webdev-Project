const { sendSuccess } = require('../../utils/apiResponse');
const registrationService = require('./registration.service');

async function registerProduct(req, res, next) {
  try {
    const registration = await registrationService.registerProduct(
      req.user,
      req.tenant,
      req.body
    );
    return sendSuccess(res, {
      statusCode: 201,
      message: 'Product registered successfully',
      data: { registration },
    });
  } catch (err) {
    return next(err);
  }
}

async function listRegistrations(req, res, next) {
  try {
    const data = await registrationService.listRegistrations(
      req.user,
      req.tenant,
      req.query
    );
    return sendSuccess(res, {
      statusCode: 200,
      message: 'Product registrations retrieved successfully',
      data,
    });
  } catch (err) {
    return next(err);
  }
}

async function getRegistrationById(req, res, next) {
  try {
    const registration = await registrationService.getRegistrationById(
      req.user,
      req.tenant,
      req.params.id
    );
    return sendSuccess(res, {
      statusCode: 200,
      message: 'Product registration retrieved successfully',
      data: { registration },
    });
  } catch (err) {
    return next(err);
  }
}

async function updateRegistration(req, res, next) {
  try {
    const registration = await registrationService.updateRegistration(
      req.user,
      req.params.id,
      req.body
    );
    return sendSuccess(res, {
      statusCode: 200,
      message: 'Product registration updated successfully',
      data: { registration },
    });
  } catch (err) {
    return next(err);
  }
}

async function verifyRegistration(req, res, next) {
  try {
    const registration = await registrationService.verifyRegistration(
      req.user,
      req.tenant,
      req.params.id,
      req.body
    );
    return sendSuccess(res, {
      statusCode: 200,
      message: `Product registration ${req.body.decision.toLowerCase()} successfully`,
      data: { registration },
    });
  } catch (err) {
    return next(err);
  }
}

async function requestCorrection(req, res, next) {
  try {
    const registration = await registrationService.requestCorrection(
      req.user,
      req.params.id,
      req.body
    );
    return sendSuccess(res, {
      statusCode: 200,
      message: 'Correction request submitted successfully',
      data: { registration },
    });
  } catch (err) {
    return next(err);
  }
}

async function getWarrantyCard(req, res, next) {
  try {
    const warrantyPass = await registrationService.getDigitalWarrantyCard(
      req.user,
      req.tenant,
      req.params.id
    );
    return sendSuccess(res, {
      statusCode: 200,
      message: 'Digital warranty pass retrieved successfully',
      data: { warrantyPass },
    });
  } catch (err) {
    return next(err);
  }
}

async function verifyPublicWarranty(req, res, next) {
  try {
    const verification = await registrationService.verifyPublicWarrantyToken(
      req.params.token
    );
    return sendSuccess(res, {
      statusCode: 200,
      message: 'Warranty verification completed',
      data: { verification },
    });
  } catch (err) {
    return next(err);
  }
}

module.exports = {
  registerProduct,
  listRegistrations,
  getRegistrationById,
  updateRegistration,
  verifyRegistration,
  requestCorrection,
  getWarrantyCard,
  verifyPublicWarranty,
};
