/**
 * usersController.js — Gestion des utilisateurs (ADMIN)
 */

const userService = require('../services/userService');

exports.getAll = async (req, res, next) => {
  try {
    res.json(await userService.getAll());
  } catch (err) {
    next(err);
  }
};

exports.getOne = async (req, res, next) => {
  try {
    const user = await userService.getById(req.params.id);
    if (!user) return res.status(404).json({ error: 'Utilisateur introuvable.' });
    res.json(user);
  } catch (err) {
    next(err);
  }
};

exports.create = async (req, res, next) => {
  try {
    const { username, password, role } = req.body;
    const id = await userService.create({ username, password, role });
    res.status(201).json({ id, message: 'Utilisateur créé avec succès.' });
  } catch (err) {
    if (err.code === 'CONFLICT') return res.status(409).json({ error: err.message });
    next(err);
  }
};

exports.update = async (req, res, next) => {
  try {
    const { username, role, password } = req.body;
    const userId = parseInt(req.params.id);

    const affected = await userService.update(userId, { username, role, password });
    if (!affected) return res.status(404).json({ error: 'Utilisateur introuvable.' });
    res.json({ message: 'Utilisateur mis à jour.' });
  } catch (err) {
    if (err.code === 'INVALID') return res.status(400).json({ error: err.message });
    next(err);
  }
};

exports.remove = async (req, res, next) => {
  try {
    const userId = parseInt(req.params.id);
    const affected = await userService.remove(userId, req.user.id);
    if (!affected) return res.status(404).json({ error: 'Utilisateur introuvable.' });
    res.json({ message: 'Utilisateur supprimé.' });
  } catch (err) {
    if (err.code === 'FORBIDDEN') return res.status(400).json({ error: err.message });
    if (err.code === 'INVALID')   return res.status(400).json({ error: err.message });
    if (err.code === 'CONFLICT')  return res.status(409).json({ error: err.message });
    next(err);
  }
};

// ── Profil complet d'un utilisateur ─────────────────────────────
exports.getStats = async (req, res, next) => {
  try {
    const userId = parseInt(req.params.id);
    const data = await userService.getStats(userId);
    if (!data) return res.status(404).json({ error: 'Utilisateur introuvable.' });
    res.json(data);
  } catch (err) {
    next(err);
  }
};
