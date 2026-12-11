const { sendSuccess } = require('../../utils/apiResponse');
const fileService = require('./file.service');

async function uploadInvoice(req, res, next) {
  try {
    const invoice = await fileService.uploadInvoice(
      req.user,
      req.tenant,
      req.file,
      req.body
    );
    return sendSuccess(res, {
      statusCode: 201,
      message: 'Invoice uploaded successfully',
      data: { invoice },
    });
  } catch (err) {
    return next(err);
  }
}

async function getFile(req, res, next) {
  try {
    const { invoice, buffer } = await fileService.getAuthorizedInvoiceFile(
      req.user,
      req.tenant,
      req.params.id
    );

    res.setHeader('Content-Type', invoice.mimeType);
    res.setHeader('Content-Length', buffer.length);
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Cache-Control', 'private, no-store');
    res.setHeader(
      'Content-Disposition',
      `inline; filename="${invoice.originalFileName}"`
    );

    return res.status(200).send(buffer);
  } catch (err) {
    return next(err);
  }
}

async function deleteFile(req, res, next) {
  try {
    await fileService.removeInvoice(req.user, req.params.id);
    return sendSuccess(res, {
      statusCode: 200,
      message: 'Invoice document removed',
    });
  } catch (err) {
    return next(err);
  }
}

async function uploadClaimEvidence(req, res, next) {
  try {
    const fileRecord = await fileService.uploadClaimEvidence(
      req.user,
      req.tenant,
      req.file
    );
    return sendSuccess(res, {
      statusCode: 201,
      message: 'Claim evidence uploaded successfully',
      data: { file: fileRecord },
    });
  } catch (err) {
    return next(err);
  }
}

module.exports = {
  uploadInvoice,
  uploadClaimEvidence,
  getFile,
  deleteFile,
};
