/**
 * rateLimit.js — Limitation du débit sur les endpoints sensibles
 */

const rateLimit = require('express-rate-limit');

// 30 tentatives / 15 min par IP sur /api/auth/login (protection brute-force)
exports.loginLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 30,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Trop de tentatives de connexion. Réessayez dans quelques minutes.' },
});
