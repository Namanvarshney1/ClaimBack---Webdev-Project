const env = require('../config/env');
const { AppError, NotFoundError } = require('../utils/AppError');
const { sendError } = require('../utils/apiResponse');

function notFoundHandler(req, res, next) {
  next(new NotFoundError(`Route not found: ${req.method} ${req.originalUrl}`));
}

// eslint-disable-next-line no-unused-vars
function errorHandler(err, req, res, next) {
  if (err instanceof AppError) {
    return sendError(res, {
      statusCode: err.statusCode,
      message: err.message,
      errors: err.errors,
    });
  }

  if (err && err.type === 'entity.parse.failed') {
    return sendError(res, {
      statusCode: 400,
      message: 'Malformed JSON request payload',
    });
  }

  if (err && err.type === 'entity.too.large') {
    return sendError(res, {
      statusCode: 413,
      message: 'Request payload exceeds maximum allowed size',
    });
  }

  if (env.NODE_ENV !== 'production' && env.NODE_ENV !== 'test') {
    console.error('[ClaimBack API Error]', err);
  }

  return sendError(res, {
    statusCode: 500,
    message: 'Internal server error',
  });
}

module.exports = {
  notFoundHandler,
  errorHandler,
};
