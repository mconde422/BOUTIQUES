/**
 * auth.js — Middleware de vérification de la session serveur
 */

module.exports = (req, res, next) => {
  if (!req.session || !req.session.userId) {
    return res.status(401).json({ error: 'Non authentifié. Veuillez vous connecter.' });
  }

  // Forme préservée pour ne pas impacter les contrôleurs existants (req.user.id/username/role)
  req.user = {
    id: req.session.userId,
    username: req.session.username,
    role: req.session.role,
  };
  next();
};
