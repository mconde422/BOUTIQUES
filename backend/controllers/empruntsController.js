/**
 * empruntsController.js — Emprunts clients
 */

const model = require('../models/empruntModel');

exports.getAll = async (req, res, next) => {
  try {
    const { statut = '', search = '' } = req.query;
    const rows = await model.getAll({ statut, search });
    res.json(rows);
  } catch (err) { next(err); }
};

exports.getStats = async (req, res, next) => {
  try {
    const stats = await model.getStats();
    res.json(stats);
  } catch (err) { next(err); }
};

exports.getOne = async (req, res, next) => {
  try {
    const emp = await model.getById(parseInt(req.params.id));
    if (!emp) return res.status(404).json({ error: 'Emprunt introuvable.' });
    res.json(emp);
  } catch (err) { next(err); }
};

exports.create = async (req, res, next) => {
  try {
    const {
      client_prenom, client_nom, client_age, client_profession,
      client_adresse, client_telephone,
      description, montant_total, date_emprunt, date_echeance,
      taux_penalite, notes,
    } = req.body;

    if (!client_prenom || !client_nom)
      return res.status(400).json({ error: 'Prénom et nom du client requis.' });
    if (!montant_total || parseFloat(montant_total) <= 0)
      return res.status(400).json({ error: 'Montant invalide.' });
    if (!date_echeance)
      return res.status(400).json({ error: 'Date d\'échéance requise.' });

    const id = await model.create({
      client_prenom, client_nom, client_age, client_profession,
      client_adresse, client_telephone,
      description, montant_total: parseFloat(montant_total),
      date_emprunt: date_emprunt || new Date().toISOString().split('T')[0],
      date_echeance, taux_penalite: parseFloat(taux_penalite) || 0,
      notes, created_by: req.user.id, role: req.user.role,
    });
    const emp = await model.getById(id);
    res.status(201).json(emp);
  } catch (err) { next(err); }
};

exports.update = async (req, res, next) => {
  try {
    const {
      client_prenom, client_nom, client_age, client_profession,
      client_adresse, client_telephone,
      description, montant_total, date_emprunt, date_echeance,
      taux_penalite, notes,
    } = req.body;

    const affected = await model.update(parseInt(req.params.id), {
      client_prenom, client_nom, client_age, client_profession,
      client_adresse, client_telephone,
      description, montant_total: parseFloat(montant_total),
      date_emprunt, date_echeance,
      taux_penalite: parseFloat(taux_penalite) || 0, notes,
    });
    if (!affected) return res.status(400).json({ error: 'Emprunt introuvable ou non modifiable.' });
    const emp = await model.getById(parseInt(req.params.id));
    res.json(emp);
  } catch (err) { next(err); }
};

exports.valider = async (req, res, next) => {
  try {
    const affected = await model.valider(parseInt(req.params.id), req.user.id);
    if (!affected) return res.status(400).json({ error: 'Emprunt introuvable ou déjà traité.' });
    const emp = await model.getById(parseInt(req.params.id));
    res.json(emp);
  } catch (err) { next(err); }
};

exports.refuser = async (req, res, next) => {
  try {
    const affected = await model.refuser(parseInt(req.params.id), {
      validated_by: req.user.id,
      notes: req.body.notes || null,
    });
    if (!affected) return res.status(400).json({ error: 'Emprunt introuvable ou déjà traité.' });
    const emp = await model.getById(parseInt(req.params.id));
    res.json(emp);
  } catch (err) { next(err); }
};

exports.encaisser = async (req, res, next) => {
  try {
    const { montant_versement } = req.body;
    if (!montant_versement || parseFloat(montant_versement) <= 0)
      return res.status(400).json({ error: 'Montant de versement invalide.' });

    const affected = await model.encaisser(parseInt(req.params.id), parseFloat(montant_versement));
    if (!affected) return res.status(400).json({ error: 'Emprunt introuvable ou non encaissable.' });
    const emp = await model.getById(parseInt(req.params.id));
    res.json(emp);
  } catch (err) { next(err); }
};

exports.annuler = async (req, res, next) => {
  try {
    const affected = await model.annuler(parseInt(req.params.id));
    if (!affected) return res.status(400).json({ error: 'Emprunt introuvable ou déjà clôturé.' });
    const emp = await model.getById(parseInt(req.params.id));
    res.json(emp);
  } catch (err) { next(err); }
};
