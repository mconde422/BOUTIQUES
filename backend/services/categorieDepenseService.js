/**
 * categorieDepenseService.js — Catégories de dépenses
 */

const categorieDepenseModel = require('../models/categorieDepenseModel');

exports.getAll  = () => categorieDepenseModel.getAll();
exports.create  = (nom) => categorieDepenseModel.create(nom);
exports.update  = (id, nom) => categorieDepenseModel.update(id, nom);
exports.remove  = (id) => categorieDepenseModel.remove(id);
