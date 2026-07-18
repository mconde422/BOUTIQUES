/**
 * categoryModel.js — Requêtes SQL pour les catégories de produits
 */

const db = require('./db');

exports.getAll = async () => {
  const [rows] = await db.execute('SELECT * FROM categories ORDER BY nom ASC');
  return rows;
};

exports.getById = async (id) => {
  const [rows] = await db.execute('SELECT * FROM categories WHERE id = ? LIMIT 1', [id]);
  return rows[0] || null;
};

exports.findByNom = async (nom) => {
  const [rows] = await db.execute('SELECT * FROM categories WHERE nom = ? LIMIT 1', [nom]);
  return rows[0] || null;
};

exports.create = async (nom) => {
  const [result] = await db.execute('INSERT INTO categories (nom) VALUES (?)', [nom]);
  return result.insertId;
};

exports.update = async (id, nom) => {
  const [result] = await db.execute('UPDATE categories SET nom = ? WHERE id = ?', [nom, id]);
  return result.affectedRows;
};

exports.remove = async (id) => {
  const [[{ count }]] = await db.execute(
    'SELECT COUNT(*) AS count FROM produits WHERE categorie_id = ?', [id]
  );
  if (count > 0) {
    const err = new Error(`Impossible de supprimer : ${count} produit(s) utilisent encore cette catégorie.`);
    err.code = 'CONFLICT';
    throw err;
  }
  const [result] = await db.execute('DELETE FROM categories WHERE id = ?', [id]);
  return result.affectedRows;
};
