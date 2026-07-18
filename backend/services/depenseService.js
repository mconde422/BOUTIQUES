/**
 * depenseService.js — Dépenses de la boutique
 */

const depenseModel = require('../models/depenseModel');

exports.getAll  = (filters) => depenseModel.getAll(filters);
exports.create  = (data)    => depenseModel.create(data);
exports.update  = (id, data) => depenseModel.update(id, data);
exports.remove  = (id)      => depenseModel.remove(id);
