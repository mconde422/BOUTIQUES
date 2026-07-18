/**
 * produitsController.js — CRUD produits
 */

const { validationResult } = require('express-validator');
const produitModel   = require('../models/produitModel');
const produitService = require('../services/produitService');

exports.getAll = async (req, res, next) => {
  try {
    const { search = '', page = 1, limit = 20, categorie_id = '' } = req.query;
    const data = await produitModel.getAll({ search, page, limit, categorie_id });
    res.json(data);
  } catch (err) {
    next(err);
  }
};

exports.getOne = async (req, res, next) => {
  try {
    const prod = await produitModel.getById(req.params.id);
    if (!prod) return res.status(404).json({ error: 'Produit introuvable.' });
    res.json(prod);
  } catch (err) {
    next(err);
  }
};

exports.create = async (req, res, next) => {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(422).json({ error: errors.array()[0].msg });
    }

    const { nom, categorie_id, description, prix_vente_gros, prix_vente_detail, unites_par_gros, stock_gros, stock_minimum, date_expiration, prix_achat, fournisseur_id, duree_garantie_jours } = req.body;
    const id = await produitModel.create({ nom, categorie_id, description, prix_vente_gros, prix_vente_detail, unites_par_gros, stock_gros, stock_minimum, date_expiration, prix_achat, fournisseur_id, duree_garantie_jours });
    res.status(201).json({ id, message: 'Produit créé avec succès.' });
  } catch (err) {
    next(err);
  }
};

// Le stock n'est plus modifiable via ce formulaire (voir stock.html/produitService.addStockMovement) :
// il est désormais dérivé du stock gros et du facteur unites_par_gros (produitModel.update
// resynchronise automatiquement le carton entamé si le facteur change).
exports.update = async (req, res, next) => {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(422).json({ error: errors.array()[0].msg });
    }

    const { nom, categorie_id, description, prix_vente_gros, prix_vente_detail, unites_par_gros, stock_minimum, date_expiration, prix_achat, fournisseur_id, duree_garantie_jours } = req.body;

    const affected = await produitModel.update(req.params.id, {
      nom, categorie_id, description, prix_vente_gros, prix_vente_detail, unites_par_gros, stock_minimum, date_expiration, prix_achat, fournisseur_id, duree_garantie_jours,
    });
    if (!affected) return res.status(404).json({ error: 'Produit introuvable.' });

    res.json({ message: 'Produit mis à jour avec succès.' });
  } catch (err) {
    if (err.code === 'STOCK') return res.status(409).json({ error: err.message });
    next(err);
  }
};

exports.softDelete = async (req, res, next) => {
  try {
    const affected = await produitModel.softDelete(req.params.id);
    if (!affected) return res.status(404).json({ error: 'Produit introuvable.' });
    res.json({ message: 'Produit supprimé avec succès.' });
  } catch (err) {
    next(err);
  }
};

// ── Fiche détail agrégée (stock, ventes, mouvements, fournisseur) ───
exports.getStockDetail = async (req, res, next) => {
  try {
    const detail = await produitService.getStockDetail(req.params.id);
    if (!detail) return res.status(404).json({ error: 'Produit introuvable.' });
    res.json(detail);
  } catch (err) {
    next(err);
  }
};

// ── Ajout d'un mouvement de stock manuel (ADMIN) ────────────────────
exports.addMouvement = async (req, res, next) => {
  try {
    const { type, delta, motif } = req.body;
    const movementId = await produitService.addStockMovement(
      req.params.id, { type, delta, motif }, req.user.id
    );
    res.status(201).json({ id: movementId, message: 'Mouvement de stock enregistré.' });
  } catch (err) {
    if (err.code === 'NOT_FOUND') return res.status(404).json({ error: err.message });
    if (err.code === 'STOCK')     return res.status(409).json({ error: err.message });
    next(err);
  }
};
