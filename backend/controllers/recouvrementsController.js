/**
 * recouvrementsController.js — Recouvrements (encaissement en tournée, magasins satellites)
 */

const recouvrementService = require('../services/recouvrementService');

exports.getAll = async (req, res, next) => {
  try {
    const { page = 1, limit = 20, magasin_id = '' } = req.query;
    const data = await recouvrementService.getAll({ page, limit, magasin_id });
    res.json(data);
  } catch (err) { next(err); }
};

exports.getOne = async (req, res, next) => {
  try {
    const recouvrement = await recouvrementService.getById(req.params.id);
    if (!recouvrement) return res.status(404).json({ error: 'Recouvrement introuvable.' });
    res.json(recouvrement);
  } catch (err) { next(err); }
};

exports.create = async (req, res, next) => {
  try {
    const result = await recouvrementService.createRecouvrement(req.user.id, req.body);
    res.status(201).json(result);
  } catch (err) {
    if (err.code === 'NOT_FOUND') return res.status(404).json({ error: err.message });
    if (err.code === 'INVALID')   return res.status(422).json({ error: err.message });
    next(err);
  }
};
