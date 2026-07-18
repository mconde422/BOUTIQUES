/**
 * categoryService.js — Catégories de produits (créer/renommer/supprimer)
 */

const categoryModel = require('../models/categoryModel');

exports.getAll = () => categoryModel.getAll();

exports.create = async (nom) => {
  const existing = await categoryModel.findByNom(nom);
  if (existing) {
    const err = new Error('Cette catégorie existe déjà.');
    err.code = 'CONFLICT';
    throw err;
  }
  return categoryModel.create(nom);
};

exports.update = async (id, nom) => {
  const current = await categoryModel.getById(id);
  if (!current) {
    const err = new Error('Catégorie introuvable.');
    err.code = 'NOT_FOUND';
    throw err;
  }
  const existing = await categoryModel.findByNom(nom);
  if (existing && existing.id !== parseInt(id, 10)) {
    const err = new Error('Cette catégorie existe déjà.');
    err.code = 'CONFLICT';
    throw err;
  }
  return categoryModel.update(id, nom);
};

exports.remove = async (id) => {
  const current = await categoryModel.getById(id);
  if (!current) {
    const err = new Error('Catégorie introuvable.');
    err.code = 'NOT_FOUND';
    throw err;
  }
  return categoryModel.remove(id); // lève CONFLICT si des produits l'utilisent encore
};
