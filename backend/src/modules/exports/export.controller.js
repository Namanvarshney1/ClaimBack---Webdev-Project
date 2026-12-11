const exportService = require('./export.service');

async function downloadCsvExport(req, res, next) {
  try {
    return await exportService.streamAuthorizedCsvExport(
      req.user,
      req.tenant,
      req.params.resource,
      req.query,
      res
    );
  } catch (err) {
    return next(err);
  }
}

module.exports = {
  downloadCsvExport,
};
