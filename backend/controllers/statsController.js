/**
 * statsController.js — Statistiques avancées (ADMIN)
 */

const statsService = require('../services/statsService');

exports.getDashboard = async (req, res, next) => {
  try {
    const data = await statsService.getDashboard();
    res.json(data);
  } catch (err) {
    next(err);
  }
};

exports.getSalesSeries = async (req, res, next) => {
  try {
    const { granularity = 'day' } = req.query;
    const data = await statsService.getSalesSeries(granularity);
    res.json(data);
  } catch (err) {
    next(err);
  }
};
