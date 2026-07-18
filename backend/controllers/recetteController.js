/**
 * recetteController.js — Recettes & bénéfice (ADMIN)
 */

const recetteService = require('../services/recetteService');

exports.getRapport = async (req, res, next) => {
  try {
    const { dateDebut = '', dateFin = '' } = req.query;
    const data = await recetteService.getRapport({ dateDebut, dateFin });
    res.json(data);
  } catch (err) {
    next(err);
  }
};
