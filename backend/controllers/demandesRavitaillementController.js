/**
 * demandesRavitaillementController.js — Demandes de ravitaillement
 */

const demandeService = require('../services/demandeRavitaillementService');

exports.getAll = async (req, res, next) => {
  try {
    const { page = 1, limit = 20, magasin_id = '', statut = '' } = req.query;
    const data = await demandeService.getAll({ page, limit, magasin_id, statut });
    res.json(data);
  } catch (err) { next(err); }
};

exports.getOne = async (req, res, next) => {
  try {
    const demande = await demandeService.getById(req.params.id);
    if (!demande) return res.status(404).json({ error: 'Demande introuvable.' });
    res.json(demande);
  } catch (err) { next(err); }
};

exports.create = async (req, res, next) => {
  try {
    const { magasin_id, description, notes } = req.body;
    const id = await demandeService.create({ magasin_id, description, notes }, req.user.id);
    res.status(201).json({ id, message: 'Demande de ravitaillement enregistrée.' });
  } catch (err) {
    if (err.code === 'NOT_FOUND') return res.status(404).json({ error: err.message });
    if (err.code === 'INVALID')   return res.status(422).json({ error: err.message });
    next(err);
  }
};

exports.update = async (req, res, next) => {
  try {
    const { description, notes } = req.body;
    const affected = await demandeService.update(req.params.id, { description, notes }, req.user.id);
    if (affected === null) return res.status(404).json({ error: 'Demande introuvable.' });
    if (!affected) return res.status(409).json({ error: 'Seule une demande en attente peut être modifiée.' });
    res.json({ message: 'Demande mise à jour.' });
  } catch (err) {
    if (err.code === 'CONFLICT') return res.status(409).json({ error: err.message });
    next(err);
  }
};

exports.refuser = async (req, res, next) => {
  try {
    const affected = await demandeService.refuser(req.params.id, req.user.id);
    if (affected === null) return res.status(404).json({ error: 'Demande introuvable.' });
    res.json({ message: 'Demande refusée.' });
  } catch (err) {
    if (err.code === 'CONFLICT') return res.status(409).json({ error: err.message });
    next(err);
  }
};

exports.annuler = async (req, res, next) => {
  try {
    const affected = await demandeService.annuler(req.params.id, req.user.id);
    if (affected === null) return res.status(404).json({ error: 'Demande introuvable.' });
    res.json({ message: 'Demande annulée.' });
  } catch (err) {
    if (err.code === 'CONFLICT') return res.status(409).json({ error: err.message });
    next(err);
  }
};
