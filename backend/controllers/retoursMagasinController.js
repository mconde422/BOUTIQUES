/**
 * retoursMagasinController.js — Retours de stock invendu magasin -> boutique principale
 */

const retourMagasinService = require('../services/retourMagasinService');

exports.getAll = async (req, res, next) => {
  try {
    const { page = 1, limit = 20, magasin_id = '' } = req.query;
    const data = await retourMagasinService.getAll({ page, limit, magasin_id });
    res.json(data);
  } catch (err) { next(err); }
};

exports.getOne = async (req, res, next) => {
  try {
    const retour = await retourMagasinService.getById(req.params.id);
    if (!retour) return res.status(404).json({ error: 'Retour introuvable.' });
    res.json(retour);
  } catch (err) { next(err); }
};

exports.create = async (req, res, next) => {
  try {
    const { magasin_id, items, motif } = req.body;
    const result = await retourMagasinService.createRetour(req.user.id, { magasin_id, items, motif });
    res.status(201).json(result);
  } catch (err) {
    if (err.code === 'INVALID')   return res.status(422).json({ error: err.message });
    if (err.code === 'NOT_FOUND') return res.status(404).json({ error: err.message });
    if (err.code === 'STOCK')     return res.status(409).json({ error: err.message });
    next(err);
  }
};
