/**
 * fournisseursController.js — Gestion des fournisseurs
 */

const { validationResult } = require('express-validator');
const fournisseurModel = require('../models/fournisseurModel');

exports.getAll = async (req, res, next) => {
  try {
    const { search = '', actif = '' } = req.query;
    const rows = await fournisseurModel.getAll({ search, actifOnly: actif === '1' });
    res.json(rows);
  } catch (err) { next(err); }
};

exports.getOne = async (req, res, next) => {
  try {
    const detail = await fournisseurModel.getDetail(req.params.id);
    if (!detail) return res.status(404).json({ error: 'Fournisseur introuvable.' });
    res.json(detail);
  } catch (err) { next(err); }
};

exports.create = async (req, res, next) => {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) return res.status(422).json({ error: errors.array()[0].msg });

    const id = await fournisseurModel.create(req.body);
    res.status(201).json({ id, message: 'Fournisseur créé.' });
  } catch (err) { next(err); }
};

exports.update = async (req, res, next) => {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) return res.status(422).json({ error: errors.array()[0].msg });

    const affected = await fournisseurModel.update(req.params.id, req.body);
    if (!affected) return res.status(404).json({ error: 'Fournisseur introuvable.' });
    res.json({ message: 'Fournisseur mis à jour.' });
  } catch (err) { next(err); }
};

exports.remove = async (req, res, next) => {
  try {
    await fournisseurModel.remove(req.params.id);
    res.json({ message: 'Fournisseur désactivé.' });
  } catch (err) { next(err); }
};
