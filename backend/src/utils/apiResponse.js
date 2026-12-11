function sendSuccess(res, { statusCode = 200, message = 'Request successful', data = null } = {}) {
  const payload = {
    success: true,
    message,
  };
  if (data !== null && data !== undefined) {
    payload.data = data;
  }
  return res.status(statusCode).json(payload);
}

function sendError(res, { statusCode = 500, message = 'Internal server error', errors = [] } = {}) {
  const payload = {
    success: false,
    message,
  };
  if (Array.isArray(errors) && errors.length > 0) {
    payload.errors = errors;
  }
  return res.status(statusCode).json(payload);
}

module.exports = {
  sendSuccess,
  sendError,
};
