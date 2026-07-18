/**
 * controlesController.js — Contrôles physiques (comptage de stock)
 */

const controlePhysiqueService = require('../services/controlePhysiqueService');

exports.getAll = async (req, res, next) => {
  try {
    const { page = 1, limit = 20, magasin_id = '' } = req.query;
    const data = await controlePhysiqueService.getAll({ page, limit, magasin_id });
    res.json(data);
  } catch (err) { next(err); }
};

exports.getOne = async (req, res, next) => {
  try {
    const controle = await controlePhysiqueService.getById(req.params.id);
    if (!controle) return res.status(404).json({ error: 'Contrôle introuvable.' });
    res.json(controle);
  } catch (err) { next(err); }
};

exports.create = async (req, res, next) => {
  try {
    const { magasin_id, libelle, date_controle, lignes } = req.body;
    const result = await controlePhysiqueService.createControle(req.user.id, { magasin_id, libelle, date_controle, lignes });
    res.status(201).json(result);
  } catch (err) {
    if (err.code === 'INVALID')   return res.status(422).json({ error: err.message });
    if (err.code === 'NOT_FOUND') return res.status(404).json({ error: err.message });
    next(err);
  }
};
