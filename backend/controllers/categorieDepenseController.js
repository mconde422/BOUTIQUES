/**
 * categorieDepenseController.js — Catégories de dépenses (ADMIN)
 */

const categorieDepenseService = require('../services/categorieDepenseService');

exports.getAll = async (req, res, next) => {
  try {
    const categories = await categorieDepenseService.getAll();
    res.json(categories);
  } catch (err) { next(err); }
};

exports.create = async (req, res, next) => {
  try {
    const id = await categorieDepenseService.create(req.body.nom);
    res.status(201).json({ id, message: 'Catégorie créée.' });
  } catch (err) {
    if (err.code === 'ER_DUP_ENTRY') return res.status(409).json({ error: 'Cette catégorie existe déjà.' });
    next(err);
  }
};

exports.update = async (req, res, next) => {
  try {
    const affected = await categorieDepenseService.update(req.params.id, req.body.nom);
    if (!affected) return res.status(404).json({ error: 'Catégorie introuvable.' });
    res.json({ message: 'Catégorie mise à jour.' });
  } catch (err) {
    if (err.code === 'ER_DUP_ENTRY') return res.status(409).json({ error: 'Cette catégorie existe déjà.' });
    next(err);
  }
};

exports.remove = async (req, res, next) => {
  try {
    const affected = await categorieDepenseService.remove(req.params.id);
    if (!affected) return res.status(404).json({ error: 'Catégorie introuvable.' });
    res.json({ message: 'Catégorie supprimée.' });
  } catch (err) {
    if (err.code === 'CONFLICT') return res.status(409).json({ error: err.message });
    next(err);
  }
};
