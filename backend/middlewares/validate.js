/**
 * validate.js — Middleware générique de validation Zod
 * Usage : validate(schema) pour req.body, validate(schema, 'query') pour req.query, etc.
 */

module.exports = (schema, source = 'body') => (req, res, next) => {
  const result = schema.safeParse(req[source]);
  if (!result.success) {
    const firstIssue = result.error.issues[0];
    return res.status(422).json({ error: firstIssue?.message || 'Requête invalide.' });
  }
  req[source] = result.data;
  next();
};
