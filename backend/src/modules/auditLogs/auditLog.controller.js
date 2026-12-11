const { sendSuccess } = require('../../utils/apiResponse');
const auditLogService = require('./auditLog.service');

async function listAuditLogs(req, res, next) {
  try {
    const result = await auditLogService.listAuditLogs(req.user, req.tenant, req.query);
    return sendSuccess(res, {
      statusCode: 200,
      data: result,
    });
  } catch (err) {
    return next(err);
  }
}

async function getAuditLogById(req, res, next) {
  try {
    const auditLog = await auditLogService.getAuditLogById(req.user, req.tenant, req.params.id);
    return sendSuccess(res, {
      statusCode: 200,
      data: { auditLog },
    });
  } catch (err) {
    return next(err);
  }
}

module.exports = {
  listAuditLogs,
  getAuditLogById,
};
