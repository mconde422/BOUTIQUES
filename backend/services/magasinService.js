/**
 * magasinService.js — Logique métier des magasins
 */

const magasinModel     = require('../models/magasinModel');
const stockMagasinModel = require('../models/stockMagasinModel');
const responsableHistoriqueModel = require('../models/magasinResponsableHistoriqueModel');

// Id figé de la boutique principale (seedée avec id=1 dans schema.sql, même convention
// que boutique_config). Enveloppé ici pour ne pas coupler tous les call sites à un id en dur.
exports.getPrincipaleId = () => 1;

exports.getAll = (filters) => magasinModel.getAll(filters);
exports.getById = (id) => magasinModel.getById(id);
exports.getStock = (id) => stockMagasinModel.getByMagasin(id);
exports.getResponsableHistorique = (id) => responsableHistoriqueModel.getByMagasin(id);

exports.create = async (data, userId) => {
  const id = await magasinModel.create(data);
  if (data.responsable_nom) {
    await responsableHistoriqueModel.insert({
      magasin_id: id, responsable_nom: data.responsable_nom,
      responsable_telephone: data.responsable_telephone, created_by: userId,
    });
  }
  return id;
};

exports.update = async (id, data, userId) => {
  const magasin = await magasinModel.getById(id);
  if (!magasin) return null;

  if (magasin.est_principale && data.is_active === false) {
    const err = new Error('La boutique principale ne peut pas être désactivée.');
    err.code = 'CONFLICT';
    throw err;
  }

  const affected = await magasinModel.update(id, data);

  // Traçabilité : un changement de responsable clôture la période en cours et en ouvre une nouvelle.
  if (data.responsable_nom !== magasin.responsable_nom) {
    await responsableHistoriqueModel.closeOpen(id);
    if (data.responsable_nom) {
      await responsableHistoriqueModel.insert({
        magasin_id: id, responsable_nom: data.responsable_nom,
        responsable_telephone: data.responsable_telephone, created_by: userId,
      });
    }
  }

  return affected;
};

exports.remove = async (id) => {
  const magasin = await magasinModel.getById(id);
  if (!magasin) return null;

  if (magasin.est_principale) {
    const err = new Error('La boutique principale ne peut pas être désactivée.');
    err.code = 'CONFLICT';
    throw err;
  }

  return magasinModel.remove(id);
};
