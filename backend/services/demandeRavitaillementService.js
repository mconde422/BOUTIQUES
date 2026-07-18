/**
 * demandeRavitaillementService.js — Demandes de ravitaillement (saisie manuelle,
 * statuts En attente / Validée / Refusée / Annulée)
 */

const demandeModel  = require('../models/demandeRavitaillementModel');
const magasinModel  = require('../models/magasinModel');

exports.getAll = (filters) => demandeModel.getAll(filters);
exports.getById = (id) => demandeModel.getById(id);

exports.create = async ({ magasin_id, description, notes }, userId) => {
  const magasin = await magasinModel.getById(magasin_id);
  if (!magasin) {
    const err = new Error('Magasin introuvable.');
    err.code = 'NOT_FOUND';
    throw err;
  }
  if (magasin.est_principale) {
    const err = new Error('La boutique principale ne peut pas faire de demande de ravitaillement.');
    err.code = 'INVALID';
    throw err;
  }

  return demandeModel.create({ magasin_id, description, notes, created_by: userId });
};

exports.update = async (id, { description, notes }, userId) => {
  const demande = await demandeModel.getById(id);
  if (!demande) return null;
  if (demande.statut !== 'EN_ATTENTE') {
    const err = new Error('Seule une demande en attente peut être modifiée.');
    err.code = 'CONFLICT';
    throw err;
  }
  return demandeModel.update(id, { description, notes, updated_by: userId });
};

exports.refuser = async (id, userId) => {
  const demande = await demandeModel.getById(id);
  if (!demande) return null;
  if (demande.statut !== 'EN_ATTENTE') {
    const err = new Error('Seule une demande en attente peut être refusée.');
    err.code = 'CONFLICT';
    throw err;
  }
  return demandeModel.refuser(id, userId);
};

exports.annuler = async (id, userId) => {
  const demande = await demandeModel.getById(id);
  if (!demande) return null;
  if (demande.statut !== 'EN_ATTENTE') {
    const err = new Error('Seule une demande en attente peut être annulée.');
    err.code = 'CONFLICT';
    throw err;
  }
  return demandeModel.annuler(id, userId);
};
