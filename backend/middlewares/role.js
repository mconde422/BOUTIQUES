/**
 * role.js — Middleware de contrôle des rôles
 * Usage : requireRole('ADMIN') ou requireRole('ADMIN', 'EMPLOYE')
 */

module.exports = (...roles) => (req, res, next) => {
  if (!req.user) {
    return res.status(401).json({ error: 'Non authentifié.' });
  }
  if (!roles.includes(req.user.role)) {
    return res.status(403).json({
      error: `Accès refusé. Rôle requis : ${roles.join(' ou ')}.`,
    });
  }
  next();
};
