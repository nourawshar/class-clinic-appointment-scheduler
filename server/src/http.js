// Shared HTTP helpers: a typed error with a machine-readable code, and an
// async wrapper so route handlers can throw instead of repeating try/catch.
class HttpError extends Error {
  constructor(status, code, message, extra) {
    super(message || code);
    this.status = status;
    this.code = code;
    this.extra = extra || {};
  }
}

const fail = (status, code, message, extra) => {
  throw new HttpError(status, code, message, extra);
};

const wrap = (fn) => (req, res, next) => {
  Promise.resolve(fn(req, res, next)).catch(next);
};

module.exports = { HttpError, fail, wrap };
