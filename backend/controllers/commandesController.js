/**
 * commandesController.js — Achats (bons de commande fournisseurs)
 */

const { validationResult } = require('express-validator');
const commandeService = require('../services/commandeService');

exports.getAll = async (req, res, next) => {
  try {
    const { page = 1, limit = 20, search = '', statut = '', statut_paiement = '' } = req.query;
    const data = await commandeService.getAll({ page, limit, search, statut, statut_paiement });
    res.json(data);
  } catch (err) { next(err); }
};

exports.getOne = async (req, res, next) => {
  try {
    const commande = await commandeService.getById(req.params.id);
    if (!commande) return res.status(404).json({ error: 'Commande introuvable.' });
    res.json(commande);
  } catch (err) { next(err); }
};

exports.create = async (req, res, next) => {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) return res.status(422).json({ error: errors.array()[0].msg });

    const { fournisseur_id, reference, date_livraison_prevue, notes, details } = req.body;
    const id = await commandeService.create({
      fournisseur_id, reference, date_livraison_prevue, notes,
      created_by: req.user.id,
      details,
    });
    res.status(201).json({ id, message: 'Commande créée.' });
  } catch (err) {
    if (err.code === 'INVALID') return res.status(422).json({ error: err.message });
    next(err);
  }
};

exports.updateStatut = async (req, res, next) => {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) return res.status(422).json({ error: errors.array()[0].msg });

    const affected = await commandeService.updateStatut(req.params.id, req.body);
    if (!affected) return res.status(404).json({ error: 'Commande introuvable.' });
    res.json({ message: 'Commande mise à jour.' });
  } catch (err) { next(err); }
};

exports.getStatsDues = async (req, res, next) => {
  try {
    const stats = await commandeService.getStatsDues();
    res.json(stats);
  } catch (err) { next(err); }
};

exports.recevoir = async (req, res, next) => {
  try {
    const result = await commandeService.recevoir(req.params.id, req.user.id);
    if (result === null) return res.status(404).json({ error: 'Commande introuvable.' });
    res.json({ message: 'Commande reçue. Stock et prix d\'achat mis à jour.' });
  } catch (err) {
    if (err.code === 'CONFLICT') return res.status(409).json({ error: err.message });
    next(err);
  }
};
