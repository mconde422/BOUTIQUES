/**
 * recetteService.js — Recettes & bénéfice (ADMIN)
 */

const recetteModel = require('../models/recetteModel');

exports.getRapport = (filters) => recetteModel.getRapport(filters);
