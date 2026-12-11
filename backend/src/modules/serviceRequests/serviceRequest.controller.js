const { sendSuccess } = require('../../utils/apiResponse');
const serviceRequestService = require('./serviceRequest.service');

async function assignServiceCenter(req, res, next) {
  try {
    const serviceRequest = await serviceRequestService.assignServiceCenter(
      req.user,
      req.tenant,
      req.params.id,
      req.body
    );
    return sendSuccess(res, {
      statusCode: 201,
      message: 'Service center assigned successfully',
      data: { serviceRequest },
    });
  } catch (err) {
    return next(err);
  }
}

async function listServiceRequests(req, res, next) {
  try {
    const data = await serviceRequestService.listServiceRequests(
      req.user,
      req.tenant,
      req.query
    );
    return sendSuccess(res, {
      statusCode: 200,
      message: 'Service requests retrieved successfully',
      data,
    });
  } catch (err) {
    return next(err);
  }
}

async function getServiceRequestById(req, res, next) {
  try {
    const serviceRequest = await serviceRequestService.getServiceRequestById(
      req.user,
      req.tenant,
      req.params.id
    );
    return sendSuccess(res, {
      statusCode: 200,
      message: 'Service request retrieved successfully',
      data: { serviceRequest },
    });
  } catch (err) {
    return next(err);
  }
}

async function accept(req, res, next) {
  try {
    const serviceRequest = await serviceRequestService.acceptAssignment(
      req.user,
      req.tenant,
      req.params.id
    );
    return sendSuccess(res, {
      statusCode: 200,
      message: 'Service assignment accepted',
      data: { serviceRequest },
    });
  } catch (err) {
    return next(err);
  }
}

async function decline(req, res, next) {
  try {
    const serviceRequest = await serviceRequestService.declineAssignment(
      req.user,
      req.tenant,
      req.params.id,
      req.body
    );
    return sendSuccess(res, {
      statusCode: 200,
      message: 'Service assignment declined',
      data: { serviceRequest },
    });
  } catch (err) {
    return next(err);
  }
}

async function inspection(req, res, next) {
  try {
    const serviceRequest = await serviceRequestService.submitInspection(
      req.user,
      req.tenant,
      req.params.id,
      req.body
    );
    return sendSuccess(res, {
      statusCode: 200,
      message: 'Inspection recorded successfully',
      data: { serviceRequest },
    });
  } catch (err) {
    return next(err);
  }
}

async function updateStatus(req, res, next) {
  try {
    const serviceRequest = await serviceRequestService.updateRepairStatus(
      req.user,
      req.tenant,
      req.params.id,
      req.body
    );
    return sendSuccess(res, {
      statusCode: 200,
      message: 'Repair status updated successfully',
      data: { serviceRequest },
    });
  } catch (err) {
    return next(err);
  }
}

async function submitReport(req, res, next) {
  try {
    const serviceRequest = await serviceRequestService.submitFinalReport(
      req.user,
      req.tenant,
      req.params.id,
      req.body
    );
    return sendSuccess(res, {
      statusCode: 200,
      message: 'Final service report submitted successfully',
      data: { serviceRequest },
    });
  } catch (err) {
    return next(err);
  }
}

module.exports = {
  assignServiceCenter,
  listServiceRequests,
  getServiceRequestById,
  accept,
  decline,
  inspection,
  updateStatus,
  submitReport,
};
