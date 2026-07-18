/**
 * depenseController.js — Dépenses de la boutique (ADMIN)
 */

const depenseService = require('../services/depenseService');

exports.getAll = async (req, res, next) => {
  try {
    const { page = 1, limit = 20, categorie_id = '', magasin_id = '', dateDebut = '', dateFin = '' } = req.query;
    const data = await depenseService.getAll({ page, limit, categorie_id, magasin_id, dateDebut, dateFin });
    res.json(data);
  } catch (err) { next(err); }
};

exports.create = async (req, res, next) => {
  try {
    const { categorie_id, magasin_id, montant, description, date_depense } = req.body;
    const id = await depenseService.create({ categorie_id, magasin_id, montant, description, date_depense, created_by: req.user.id });
    res.status(201).json({ id, message: 'Dépense enregistrée.' });
  } catch (err) { next(err); }
};

exports.update = async (req, res, next) => {
  try {
    const { categorie_id, magasin_id, montant, description, date_depense } = req.body;
    const affected = await depenseService.update(req.params.id, { categorie_id, magasin_id, montant, description, date_depense });
    if (!affected) return res.status(404).json({ error: 'Dépense introuvable.' });
    res.json({ message: 'Dépense mise à jour.' });
  } catch (err) { next(err); }
};

exports.remove = async (req, res, next) => {
  try {
    const affected = await depenseService.remove(req.params.id);
    if (!affected) return res.status(404).json({ error: 'Dépense introuvable.' });
    res.json({ message: 'Dépense supprimée.' });
  } catch (err) { next(err); }
};
