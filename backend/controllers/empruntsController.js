/**
 * empruntsController.js — Emprunts clients (panier de produits)
 */

const empruntService = require('../services/empruntService');

exports.getAll = async (req, res, next) => {
  try {
    const { statut = '', search = '' } = req.query;
    res.json(await empruntService.getAll({ statut, search }));
  } catch (err) { next(err); }
};

exports.getStats = async (req, res, next) => {
  try {
    res.json(await empruntService.getStats());
  } catch (err) { next(err); }
};

exports.getOne = async (req, res, next) => {
  try {
    const emp = await empruntService.getById(parseInt(req.params.id, 10));
    if (!emp) return res.status(404).json({ error: 'Emprunt introuvable.' });
    res.json(emp);
  } catch (err) { next(err); }
};

exports.create = async (req, res, next) => {
  try {
    const {
      client_prenom, client_nom, client_age, client_profession, client_adresse, client_telephone,
      items, date_emprunt, date_echeance, taux_penalite, notes,
    } = req.body;

    const id = await empruntService.createEmprunt(req.user.id, req.user.role, {
      client_prenom, client_nom, client_age, client_profession, client_adresse, client_telephone,
      items, date_emprunt, date_echeance, taux_penalite, notes,
    });
    res.status(201).json(await empruntService.getById(id));
  } catch (err) {
    if (err.code === 'INVALID')   return res.status(422).json({ error: err.message });
    if (err.code === 'NOT_FOUND') return res.status(404).json({ error: err.message });
    if (err.code === 'STOCK')     return res.status(409).json({ error: err.message });
    next(err);
  }
};

exports.update = async (req, res, next) => {
  try {
    const {
      client_prenom, client_nom, client_age, client_profession, client_adresse, client_telephone,
      date_echeance, taux_penalite, notes,
    } = req.body;

    const affected = await empruntService.update(parseInt(req.params.id, 10), {
      client_prenom, client_nom, client_age, client_profession, client_adresse, client_telephone,
      date_echeance, taux_penalite, notes,
    });
    if (!affected) return res.status(409).json({ error: 'Emprunt introuvable ou non modifiable.' });
    res.json(await empruntService.getById(parseInt(req.params.id, 10)));
  } catch (err) { next(err); }
};

exports.valider = async (req, res, next) => {
  try {
    const affected = await empruntService.valider(parseInt(req.params.id, 10), req.user.id);
    if (!affected) return res.status(409).json({ error: 'Emprunt introuvable ou déjà traité.' });
    res.json(await empruntService.getById(parseInt(req.params.id, 10)));
  } catch (err) { next(err); }
};

exports.refuser = async (req, res, next) => {
  try {
    await empruntService.refuser(parseInt(req.params.id, 10), req.user.id, req.body.notes || null);
    res.json(await empruntService.getById(parseInt(req.params.id, 10)));
  } catch (err) {
    if (err.code === 'NOT_FOUND') return res.status(404).json({ error: err.message });
    if (err.code === 'CONFLICT')  return res.status(409).json({ error: err.message });
    next(err);
  }
};

exports.rembourser = async (req, res, next) => {
  try {
    const affected = await empruntService.rembourser(parseInt(req.params.id, 10));
    if (!affected) return res.status(409).json({ error: 'Emprunt introuvable ou non remboursable (doit être actif).' });
    res.json(await empruntService.getById(parseInt(req.params.id, 10)));
  } catch (err) { next(err); }
};

exports.annuler = async (req, res, next) => {
  try {
    await empruntService.annuler(parseInt(req.params.id, 10), req.user.id);
    res.json(await empruntService.getById(parseInt(req.params.id, 10)));
  } catch (err) {
    if (err.code === 'NOT_FOUND') return res.status(404).json({ error: err.message });
    if (err.code === 'CONFLICT')  return res.status(409).json({ error: err.message });
    next(err);
  }
};
