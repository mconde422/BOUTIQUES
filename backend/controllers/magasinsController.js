/**
 * magasinsController.js — Gestion des magasins
 */

const magasinService = require('../services/magasinService');

exports.getAll = async (req, res, next) => {
  try {
    const { search = '', actif = '' } = req.query;
    const rows = await magasinService.getAll({ search, actifOnly: actif === '1' });
    res.json(rows);
  } catch (err) { next(err); }
};

exports.getOne = async (req, res, next) => {
  try {
    const magasin = await magasinService.getById(req.params.id);
    if (!magasin) return res.status(404).json({ error: 'Magasin introuvable.' });
    res.json(magasin);
  } catch (err) { next(err); }
};

exports.getStock = async (req, res, next) => {
  try {
    const magasin = await magasinService.getById(req.params.id);
    if (!magasin) return res.status(404).json({ error: 'Magasin introuvable.' });
    const stock = await magasinService.getStock(req.params.id);
    res.json(stock);
  } catch (err) { next(err); }
};

exports.create = async (req, res, next) => {
  try {
    const id = await magasinService.create(req.body, req.user.id);
    res.status(201).json({ id, message: 'Magasin créé.' });
  } catch (err) { next(err); }
};

exports.update = async (req, res, next) => {
  try {
    const result = await magasinService.update(req.params.id, req.body, req.user.id);
    if (result === null) return res.status(404).json({ error: 'Magasin introuvable.' });
    res.json({ message: 'Magasin mis à jour.' });
  } catch (err) {
    if (err.code === 'CONFLICT') return res.status(409).json({ error: err.message });
    next(err);
  }
};

exports.getResponsableHistorique = async (req, res, next) => {
  try {
    const magasin = await magasinService.getById(req.params.id);
    if (!magasin) return res.status(404).json({ error: 'Magasin introuvable.' });
    res.json(await magasinService.getResponsableHistorique(req.params.id));
  } catch (err) { next(err); }
};

exports.remove = async (req, res, next) => {
  try {
    const result = await magasinService.remove(req.params.id);
    if (result === null) return res.status(404).json({ error: 'Magasin introuvable.' });
    res.json({ message: 'Magasin désactivé.' });
  } catch (err) {
    if (err.code === 'CONFLICT') return res.status(409).json({ error: err.message });
    next(err);
  }
};
