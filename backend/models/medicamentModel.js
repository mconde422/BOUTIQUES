/**
 * medicamentModel.js — Requêtes SQL pour la table medicaments
 */

const db = require('./db');

exports.getAll = async ({ search = '', page = 1, limit = 20, categorie = '' } = {}) => {
  const safeLimit  = parseInt(limit)  || 20;
  const safePage   = parseInt(page)   || 1;
  const safeOffset = (safePage - 1) * safeLimit;
  const like       = `%${search}%`;

  const [rows] = await db.execute(
    `SELECT SQL_CALC_FOUND_ROWS *
     FROM medicaments
     WHERE is_deleted = FALSE
       AND nom LIKE ?
       AND (? = '' OR categorie = ?)
     ORDER BY nom ASC
     LIMIT ${safeLimit} OFFSET ${safeOffset}`,
    [like, categorie, categorie]
  );

  const [[{ total }]] = await db.execute('SELECT FOUND_ROWS() AS total');
  return { rows, total };
};

exports.getById = async (id) => {
  const [rows] = await db.execute(
    'SELECT * FROM medicaments WHERE id = ? AND is_deleted = FALSE LIMIT 1',
    [id]
  );
  return rows[0] || null;
};

exports.getCategories = async () => {
  const [rows] = await db.execute(
    `SELECT DISTINCT categorie
     FROM medicaments
     WHERE is_deleted = FALSE AND categorie IS NOT NULL AND categorie != ''
     ORDER BY categorie ASC`
  );
  return rows.map(r => r.categorie);
};

exports.create = async ({ nom, categorie, description, prix, stock, stock_minimum, date_expiration, fournisseur_id, prix_achat }) => {
  const [result] = await db.execute(
    `INSERT INTO medicaments (nom, categorie, description, prix, stock, stock_minimum, date_expiration, fournisseur_id, prix_achat)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [nom, categorie || null, description || null, prix, stock, stock_minimum || 10, date_expiration || null, fournisseur_id || null, prix_achat || null]
  );
  return result.insertId;
};

exports.update = async (id, { nom, categorie, description, prix, stock, stock_minimum, date_expiration, fournisseur_id, prix_achat }) => {
  const [result] = await db.execute(
    `UPDATE medicaments
     SET nom = ?, categorie = ?, description = ?, prix = ?, stock = ?, stock_minimum = ?, date_expiration = ?, fournisseur_id = ?, prix_achat = ?
     WHERE id = ? AND is_deleted = FALSE`,
    [nom, categorie || null, description || null, prix, stock, stock_minimum || 10, date_expiration || null, fournisseur_id || null, prix_achat || null, id]
  );
  return result.affectedRows;
};

exports.softDelete = async (id) => {
  const [result] = await db.execute(
    'UPDATE medicaments SET is_deleted = TRUE WHERE id = ?',
    [id]
  );
  return result.affectedRows;
};

exports.decrementStock = async (conn, id, quantite) => {
  const [result] = await conn.execute(
    'UPDATE medicaments SET stock = stock - ? WHERE id = ? AND is_deleted = FALSE',
    [quantite, id]
  );
  return result.affectedRows;
};

exports.getStockAlertes = async () => {
  const [rows] = await db.execute(
    `SELECT id, nom, stock, stock_minimum, categorie
     FROM medicaments
     WHERE is_deleted = FALSE AND stock <= stock_minimum
     ORDER BY stock ASC`
  );
  return rows;
};

exports.getExpirationAlertes = async (joursAvant = 30) => {
  const [rows] = await db.execute(
    `SELECT id, nom, date_expiration, stock, categorie
     FROM medicaments
     WHERE is_deleted = FALSE
       AND date_expiration IS NOT NULL
       AND date_expiration <= DATE_ADD(CURDATE(), INTERVAL ? DAY)
     ORDER BY date_expiration ASC`,
    [joursAvant]
  );
  return rows;
};
