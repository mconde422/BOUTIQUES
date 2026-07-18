/**
 * retourService.js — Retours clients sous garantie
 */

const retourModel = require('../models/retourModel');

exports.getAll = (filters) => retourModel.getAll(filters);

exports.createRetour = (data) => retourModel.create(data);
