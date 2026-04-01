/**
 * commandesController.js — Bons de commande fournisseurs
 */

const { validationResult } = require('express-validator');
const commandeModel = require('../models/commandeModel');

exports.getAll = async (req, res, next) => {
  try {
    const { page = 1, limit = 20, search = '', statut = '', statut_paiement = '' } = req.query;
    const data = await commandeModel.getAll({ page, limit, search, statut, statut_paiement });
    res.json(data);
  } catch (err) { next(err); }
};

exports.getOne = async (req, res, next) => {
  try {
    const commande = await commandeModel.getById(req.params.id);
    if (!commande) return res.status(404).json({ error: 'Commande introuvable.' });
    res.json(commande);
  } catch (err) { next(err); }
};

exports.create = async (req, res, next) => {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) return res.status(422).json({ error: errors.array()[0].msg });

    const { fournisseur_id, reference, date_livraison_prevue, notes, details } = req.body;

    if (!details || !details.length) {
      return res.status(422).json({ error: 'La commande doit contenir au moins un médicament.' });
    }

    const id = await commandeModel.create({
      fournisseur_id, reference, date_livraison_prevue, notes,
      created_by: req.user.id,
      details,
    });
    res.status(201).json({ id, message: 'Commande créée.' });
  } catch (err) { next(err); }
};

exports.updateStatut = async (req, res, next) => {
  try {
    const affected = await commandeModel.updateStatut(req.params.id, req.body);
    if (!affected) return res.status(404).json({ error: 'Commande introuvable.' });
    res.json({ message: 'Commande mise à jour.' });
  } catch (err) { next(err); }
};

exports.getStatsDues = async (req, res, next) => {
  try {
    const stats = await commandeModel.getStatsDues();
    res.json(stats);
  } catch (err) { next(err); }
};
