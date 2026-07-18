/**
 * commandeService.js — Achats fournisseurs (commandes_fournisseur / commande_lignes)
 */

const commandeModel = require('../models/commandeModel');

exports.getAll         = (filters) => commandeModel.getAll(filters);
exports.getById         = (id) => commandeModel.getById(id);
exports.getStatsDues    = () => commandeModel.getStatsDues();

exports.create = async ({ fournisseur_id, reference, date_livraison_prevue, notes, created_by, details }) => {
  if (!details || !details.length) {
    const err = new Error('La commande doit contenir au moins un produit.');
    err.code = 'INVALID';
    throw err;
  }
  return commandeModel.create({ fournisseur_id, reference, date_livraison_prevue, notes, created_by, details });
};

exports.updateStatut = (id, data) => commandeModel.updateStatut(id, data);

// Réception : transaction atomique, incrémente le stock, écrase prix_achat,
// trace un mouvement RECEPTION par ligne (voir commandeModel.recevoir).
exports.recevoir = (id, userId) => commandeModel.recevoir(id, userId);
