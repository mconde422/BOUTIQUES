/**
 * categorieDepenseModel.js — Requêtes SQL pour les catégories de dépenses
 */

const db = require('./db');

exports.getAll = async () => {
  const [rows] = await db.execute('SELECT * FROM categories_depenses ORDER BY nom ASC');
  return rows;
};

exports.create = async (nom) => {
  const [result] = await db.execute(
    'INSERT INTO categories_depenses (nom) VALUES (?)', [nom]
  );
  return result.insertId;
};

exports.update = async (id, nom) => {
  const [result] = await db.execute(
    'UPDATE categories_depenses SET nom = ? WHERE id = ?', [nom, id]
  );
  return result.affectedRows;
};

exports.remove = async (id) => {
  const [[{ count }]] = await db.execute(
    'SELECT COUNT(*) AS count FROM depenses WHERE categorie_id = ?', [id]
  );
  if (count > 0) {
    const err = new Error('Cette catégorie est utilisée par des dépenses existantes.');
    err.code = 'CONFLICT';
    throw err;
  }
  const [result] = await db.execute('DELETE FROM categories_depenses WHERE id = ?', [id]);
  return result.affectedRows;
};
