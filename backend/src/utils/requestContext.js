const { AsyncLocalStorage } = require('async_hooks');
const crypto = require('crypto');

const requestContextStorage = new AsyncLocalStorage();

function getRequestContext() {
  return requestContextStorage.getStore() || {};
}

function attachRequestContext(req, res, next) {
  const incomingId = String(req.headers['x-request-id'] || '').trim();
  const safeId = /^[A-Za-z0-9_-]{6,64}$/.test(incomingId)
    ? incomingId
    : `req_${crypto.randomBytes(6).toString('hex')}`;

  req.requestId = safeId;
  res.setHeader('X-Request-Id', safeId);

  const ctx = {
    requestId: safeId,
    ipAddress: req.ip || req.socket?.remoteAddress || null,
    userAgent: String(req.headers['user-agent'] || '').slice(0, 200) || null,
  };

  requestContextStorage.run(ctx, () => next());
}

module.exports = {
  attachRequestContext,
  getRequestContext,
};
