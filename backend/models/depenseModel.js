/**
 * depenseModel.js — Requêtes SQL pour les dépenses de la boutique
 */

const db = require('./db');

exports.getAll = async ({ page = 1, limit = 20, categorie_id = '', magasin_id = '', dateDebut = '', dateFin = '' } = {}) => {
  const safeLimit  = parseInt(limit)  || 20;
  const safePage   = parseInt(page)   || 1;
  const safeOffset = (safePage - 1) * safeLimit;

  let where = '1=1';
  const params = [];
  if (categorie_id) { where += ' AND d.categorie_id = ?';      params.push(categorie_id); }
  if (magasin_id)   { where += ' AND d.magasin_id = ?';        params.push(magasin_id); }
  if (dateDebut)    { where += ' AND d.date_depense >= ?';     params.push(dateDebut); }
  if (dateFin)      { where += ' AND d.date_depense <= ?';     params.push(dateFin); }

  const [rows] = await db.execute(
    `SELECT SQL_CALC_FOUND_ROWS
       d.*, c.nom AS categorie_nom, m.nom AS magasin_nom, u.username AS created_by_name
     FROM depenses d
     JOIN categories_depenses c ON d.categorie_id = c.id
     JOIN magasins m ON d.magasin_id = m.id
     JOIN users u ON d.created_by = u.id
     WHERE ${where}
     ORDER BY d.date_depense DESC, d.id DESC
     LIMIT ${safeLimit} OFFSET ${safeOffset}`,
    params
  );
  const [[{ total }]] = await db.execute('SELECT FOUND_ROWS() AS total');
  return { rows, total };
};

exports.create = async ({ categorie_id, magasin_id, montant, description, date_depense, created_by }) => {
  const [result] = await db.execute(
    `INSERT INTO depenses (categorie_id, magasin_id, montant, description, date_depense, created_by)
     VALUES (?, ?, ?, ?, ?, ?)`,
    [categorie_id, magasin_id, montant, description || null, date_depense, created_by]
  );
  return result.insertId;
};

exports.update = async (id, { categorie_id, magasin_id, montant, description, date_depense }) => {
  const [result] = await db.execute(
    `UPDATE depenses SET categorie_id = ?, magasin_id = ?, montant = ?, description = ?, date_depense = ? WHERE id = ?`,
    [categorie_id, magasin_id, montant, description || null, date_depense, id]
  );
  return result.affectedRows;
};

exports.remove = async (id) => {
  const [result] = await db.execute('DELETE FROM depenses WHERE id = ?', [id]);
  return result.affectedRows;
};

exports.getTotalPeriode = async ({ dateDebut = '', dateFin = '', magasin_id = '' } = {}) => {
  let where = '1=1';
  const params = [];
  if (dateDebut)  { where += ' AND date_depense >= ?'; params.push(dateDebut); }
  if (dateFin)    { where += ' AND date_depense <= ?'; params.push(dateFin); }
  if (magasin_id) { where += ' AND magasin_id = ?';    params.push(magasin_id); }

  const [[row]] = await db.execute(
    `SELECT COALESCE(SUM(montant), 0) AS total FROM depenses WHERE ${where}`,
    params
  );
  return row.total;
};
