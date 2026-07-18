/**
 * categoryController.js — Catégories de produits
 */

const categoryService = require('../services/categoryService');

const mapError = (err, res, next) => {
  if (err.code === 'NOT_FOUND') return res.status(404).json({ error: err.message });
  if (err.code === 'CONFLICT')  return res.status(409).json({ error: err.message });
  next(err);
};

exports.getAll = async (req, res, next) => {
  try {
    res.json({ data: await categoryService.getAll() });
  } catch (err) { next(err); }
};

exports.create = async (req, res, next) => {
  try {
    const id = await categoryService.create(req.body.nom);
    res.status(201).json({ id, message: 'Catégorie créée.' });
  } catch (err) { mapError(err, res, next); }
};

exports.update = async (req, res, next) => {
  try {
    await categoryService.update(req.params.id, req.body.nom);
    res.json({ message: 'Catégorie mise à jour.' });
  } catch (err) { mapError(err, res, next); }
};

exports.remove = async (req, res, next) => {
  try {
    await categoryService.remove(req.params.id);
    res.json({ message: 'Catégorie supprimée.' });
  } catch (err) { mapError(err, res, next); }
};
