const { sendSuccess } = require('../../utils/apiResponse');
const schedulerService = require('./scheduler.service');

async function listJobs(req, res, next) {
  try {
    const jobs = await schedulerService.listJobs();
    return sendSuccess(res, { statusCode: 200, data: { jobs } });
  } catch (err) {
    return next(err);
  }
}

async function getJobById(req, res, next) {
  try {
    const job = await schedulerService.getJobById(req.params.id);
    return sendSuccess(res, { statusCode: 200, data: { job } });
  } catch (err) {
    return next(err);
  }
}

async function runJobNow(req, res, next) {
  try {
    const simDate = req.body?.simulationDate ? new Date(req.body.simulationDate) : new Date();
    const result = await schedulerService.runJob(req.params.id, {
      trigger: 'manual',
      actor: req.user,
      now: simDate,
      simulation: Boolean(req.body?.simulationDate),
    });
    return sendSuccess(res, {
      statusCode: 200,
      message: 'Scheduled job executed',
      data: result,
    });
  } catch (err) {
    return next(err);
  }
}

async function updateJobConfig(req, res, next) {
  try {
    const job = await schedulerService.updateJobConfig(req.params.id, req.user, req.body);
    return sendSuccess(res, {
      statusCode: 200,
      message: 'Scheduled job configuration updated',
      data: { job },
    });
  } catch (err) {
    return next(err);
  }
}

module.exports = {
  listJobs,
  getJobById,
  runJobNow,
  updateJobConfig,
};
