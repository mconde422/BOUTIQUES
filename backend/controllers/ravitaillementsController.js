/**
 * ravitaillementsController.js — Transferts de stock boutique principale -> magasin
 */

const ravitaillementService = require('../services/ravitaillementService');

exports.getAll = async (req, res, next) => {
  try {
    const { page = 1, limit = 20, magasin_id = '', statut = '' } = req.query;
    const data = await ravitaillementService.getAll({ page, limit, magasin_id, statut });
    res.json(data);
  } catch (err) { next(err); }
};

exports.getOne = async (req, res, next) => {
  try {
    const ravitaillement = await ravitaillementService.getById(req.params.id);
    if (!ravitaillement) return res.status(404).json({ error: 'Ravitaillement introuvable.' });
    res.json(ravitaillement);
  } catch (err) { next(err); }
};

exports.create = async (req, res, next) => {
  try {
    const { magasin_id, items, frais_transport, notes, demande_id } = req.body;
    const result = await ravitaillementService.createRavitaillement(req.user.id, { magasin_id, items, frais_transport, notes, demande_id });
    res.status(201).json(result);
  } catch (err) {
    if (err.code === 'INVALID')   return res.status(422).json({ error: err.message });
    if (err.code === 'NOT_FOUND') return res.status(404).json({ error: err.message });
    if (err.code === 'STOCK')     return res.status(409).json({ error: err.message });
    if (err.code === 'CONFLICT')  return res.status(409).json({ error: err.message });
    next(err);
  }
};

exports.annuler = async (req, res, next) => {
  try {
    await ravitaillementService.annulerRavitaillement(req.params.id, req.user.id, req.body.motif);
    res.json({ message: 'Ravitaillement annulé.' });
  } catch (err) {
    if (err.code === 'NOT_FOUND') return res.status(404).json({ error: err.message });
    if (err.code === 'CONFLICT')  return res.status(409).json({ error: err.message });
    next(err);
  }
};
