/**
 * statsController.js — Statistiques avancées (ADMIN)
 */

const venteModel      = require('../models/venteModel');
const medicamentModel = require('../models/medicamentModel');

exports.getDashboard = async (req, res, next) => {
  try {
    const [
      statsJour,
      statsMois,
      statsTotal,
      topProduits,
      stockAlertes,
      expirationAlertes,
      meilleurVendeur,
      evolutionVentes,
    ] = await Promise.all([
      venteModel.getStatsJour(),
      venteModel.getStatsMois(),
      venteModel.getStatsTotal(),
      venteModel.getTopProduits(5),
      medicamentModel.getStockAlertes(),
      medicamentModel.getExpirationAlertes(30),
      venteModel.getMeilleurVendeur(),
      venteModel.getEvolutionVentes(30),
    ]);

    res.json({
      statsJour,
      statsMois,
      statsTotal,
      topProduits,
      stockAlertes,
      expirationAlertes,
      meilleurVendeur,
      evolutionVentes,
    });
  } catch (err) {
    next(err);
  }
};
