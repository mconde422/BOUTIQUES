/**
 * ventesController.js — Caisse (transactions + lignes de vente)
 */

const venteService = require('../services/venteService');

exports.createBatch = async (req, res, next) => {
  try {
    const { items, rabais_total } = req.body;
    const result = await venteService.createVenteBatch(req.user.id, items, rabais_total);
    res.status(201).json(result);
  } catch (err) {
    if (err.code === 'INVALID')   return res.status(422).json({ error: err.message });
    if (err.code === 'NOT_FOUND') return res.status(404).json({ error: err.message });
    if (err.code === 'STOCK')     return res.status(409).json({ error: err.message });
    next(err);
  }
};

// EMPLOYE : ne voit que ses propres transactions — ADMIN voit tout
exports.getTransactions = async (req, res, next) => {
  try {
    const { page = 1, limit = 20, search = '', dateDebut = '', dateFin = '', ticket = '' } = req.query;
    const vendeurId = req.user.role === 'ADMIN' ? null : req.user.id;
    const data = await venteService.getTransactions({ page, limit, search, dateDebut, dateFin, ticket, vendeurId });
    res.json(data);
  } catch (err) {
    next(err);
  }
};

exports.getTransaction = async (req, res, next) => {
  try {
    const vendeurId = req.user.role === 'ADMIN' ? null : req.user.id;
    const transaction = await venteService.getTransaction(req.params.id, vendeurId);
    if (!transaction) return res.status(404).json({ error: 'Transaction introuvable.' });
    res.json(transaction);
  } catch (err) {
    next(err);
  }
};
