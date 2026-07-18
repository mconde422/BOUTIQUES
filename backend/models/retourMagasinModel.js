/**
 * retourMagasinModel.js — Requêtes SQL pour les retours de stock invendu
 * d'un magasin satellite vers la boutique principale.
 */

const db = require('./db');

exports.insertRetour = async (conn, { magasin_id, motif, created_by }) => {
  const [result] = await conn.execute(
    `INSERT INTO retours_magasin (magasin_id, motif, created_by) VALUES (?, ?, ?)`,
    [magasin_id, motif || null, created_by]
  );
  return result.insertId;
};

exports.insertLigne = async (conn, { retour_magasin_id, produit_id, quantite, montant_valeur_reduit }) => {
  const [result] = await conn.execute(
    `INSERT INTO retour_magasin_lignes (retour_magasin_id, produit_id, quantite, montant_valeur_reduit)
     VALUES (?, ?, ?, ?)`,
    [retour_magasin_id, produit_id, quantite, montant_valeur_reduit]
  );
  return result.insertId;
};

exports.getAll = async ({ page = 1, limit = 20, magasin_id = '' } = {}) => {
  const safeLimit  = parseInt(limit)  || 20;
  const safePage   = parseInt(page)   || 1;
  const safeOffset = (safePage - 1) * safeLimit;

  let where = '1=1';
  const params = [];
  if (magasin_id) { where += ' AND r.magasin_id = ?'; params.push(magasin_id); }

  const [rows] = await db.execute(
    `SELECT SQL_CALC_FOUND_ROWS
       r.id, r.magasin_id, m.nom AS magasin_nom, r.motif, r.created_at, u.username AS created_by_name,
       (SELECT COUNT(*) FROM retour_magasin_lignes WHERE retour_magasin_id = r.id) AS nb_lignes,
       (SELECT COALESCE(SUM(montant_valeur_reduit), 0) FROM retour_magasin_lignes WHERE retour_magasin_id = r.id) AS montant_total
     FROM retours_magasin r
     JOIN magasins m ON m.id = r.magasin_id
     JOIN users u ON r.created_by = u.id
     WHERE ${where}
     ORDER BY r.created_at DESC
     LIMIT ${safeLimit} OFFSET ${safeOffset}`,
    params
  );
  const [[{ total }]] = await db.execute('SELECT FOUND_ROWS() AS total');
  return { rows, total };
};

exports.getById = async (id) => {
  const [rRows] = await db.execute(
    `SELECT r.*, m.nom AS magasin_nom, u.username AS created_by_name
     FROM retours_magasin r
     JOIN magasins m ON m.id = r.magasin_id
     JOIN users u ON r.created_by = u.id
     WHERE r.id = ? LIMIT 1`,
    [id]
  );
  if (!rRows[0]) return null;

  const [lignes] = await db.execute(
    `SELECT rl.*, p.nom AS produit_nom
     FROM retour_magasin_lignes rl
     JOIN produits p ON p.id = rl.produit_id
     WHERE rl.retour_magasin_id = ?
     ORDER BY rl.id ASC`,
    [id]
  );

  return { ...rRows[0], lignes };
};
