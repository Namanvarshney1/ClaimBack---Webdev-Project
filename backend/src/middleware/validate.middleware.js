const { ValidationError } = require('../utils/AppError');

function formatZodErrors(zodError) {
  return zodError.issues.map((issue) => ({
    field: issue.path.join('.') || 'body',
    message: issue.message,
  }));
}

function validate(schema, source = 'body') {
  return (req, res, next) => {
    const result = schema.safeParse(req[source]);
    if (!result.success) {
      return next(new ValidationError('Validation failed', formatZodErrors(result.error), 422));
    }
    req[source] = result.data;
    return next();
  };
}

module.exports = {
  validate,
};
