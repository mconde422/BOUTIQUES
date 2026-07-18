/**
 * retourController.js — Retours clients (garantie)
 */

const retourService = require('../services/retourService');

exports.getAll = async (req, res, next) => {
  try {
    const { page = 1, limit = 20 } = req.query;
    const createdBy = req.user.role === 'ADMIN' ? null : req.user.id;
    const data = await retourService.getAll({ page, limit, createdBy });
    res.json(data);
  } catch (err) {
    next(err);
  }
};

exports.create = async (req, res, next) => {
  try {
    const { vente_id, quantite, montant_rembourse, motif, remis_en_stock } = req.body;
    const id = await retourService.createRetour({
      vente_id, quantite, montant_rembourse, motif, remis_en_stock,
      created_by: req.user.id,
      isAdmin: req.user.role === 'ADMIN',
    });
    res.status(201).json({ id, message: 'Retour enregistré avec succès.' });
  } catch (err) {
    if (err.code === 'NOT_FOUND') return res.status(404).json({ error: err.message });
    if (err.code === 'FORBIDDEN') return res.status(403).json({ error: err.message });
    if (err.code === 'INVALID')   return res.status(422).json({ error: err.message });
    next(err);
  }
};
