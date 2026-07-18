/**
 * controlePhysiqueModel.js — Requêtes SQL pour les contrôles physiques
 * (comptage de stock) et leurs lignes. Table immuable : aucune fonction
 * update/delete n'existe volontairement dans ce fichier.
 */

const db = require('./db');

exports.insertControle = async (conn, { magasin_id, libelle, date_controle, created_by }) => {
  const [result] = await conn.execute(
    `INSERT INTO controles_physiques (magasin_id, libelle, date_controle, created_by)
     VALUES (?, ?, COALESCE(?, CURDATE()), ?)`,
    [magasin_id, libelle || null, date_controle || null, created_by]
  );
  return result.insertId;
};

exports.insertLigne = async (conn, {
  controle_id, produit_id, quantite_theorique, quantite_constatee, quantite_perte, motif_perte,
}) => {
  const [result] = await conn.execute(
    `INSERT INTO controle_lignes
       (controle_id, produit_id, quantite_theorique, quantite_constatee, quantite_perte, motif_perte)
     VALUES (?, ?, ?, ?, ?, ?)`,
    [controle_id, produit_id, quantite_theorique, quantite_constatee, quantite_perte, motif_perte || null]
  );
  return result.insertId;
};

exports.getAll = async ({ page = 1, limit = 20, magasin_id = '' } = {}) => {
  const safeLimit  = parseInt(limit)  || 20;
  const safePage   = parseInt(page)   || 1;
  const safeOffset = (safePage - 1) * safeLimit;

  let where = '1=1';
  const params = [];
  if (magasin_id) { where += ' AND c.magasin_id = ?'; params.push(magasin_id); }

  const [rows] = await db.execute(
    `SELECT SQL_CALC_FOUND_ROWS
       c.id, c.magasin_id, m.nom AS magasin_nom, c.libelle, c.date_controle, c.created_at,
       u.username AS created_by_name,
       (SELECT COUNT(*) FROM controle_lignes WHERE controle_id = c.id) AS nb_lignes,
       (SELECT COALESCE(SUM(quantite_constatee - quantite_theorique), 0) FROM controle_lignes WHERE controle_id = c.id) AS ecart_total,
       (SELECT COALESCE(SUM(CASE WHEN quantite_constatee > quantite_theorique THEN 1 ELSE 0 END), 0) FROM controle_lignes WHERE controle_id = c.id) AS nb_surplus
     FROM controles_physiques c
     JOIN magasins m ON m.id = c.magasin_id
     JOIN users u ON c.created_by = u.id
     WHERE ${where}
     ORDER BY c.created_at DESC
     LIMIT ${safeLimit} OFFSET ${safeOffset}`,
    params
  );
  const [[{ total }]] = await db.execute('SELECT FOUND_ROWS() AS total');
  return { rows, total };
};

exports.getById = async (id) => {
  const [rows] = await db.execute(
    `SELECT c.*, m.nom AS magasin_nom, u.username AS created_by_name
     FROM controles_physiques c
     JOIN magasins m ON m.id = c.magasin_id
     JOIN users u ON c.created_by = u.id
     WHERE c.id = ? LIMIT 1`,
    [id]
  );
  if (!rows[0]) return null;

  const [lignes] = await db.execute(
    `SELECT cl.*, p.nom AS produit_nom
     FROM controle_lignes cl
     JOIN produits p ON p.id = cl.produit_id
     WHERE cl.controle_id = ?
     ORDER BY cl.id ASC`,
    [id]
  );

  return { ...rows[0], lignes };
};

// Dernier contrôle d'un magasin pour un produit donné (affichage "jamais contrôlé" sinon).
exports.getDernierControleProduit = async (magasinId, produitId) => {
  const [rows] = await db.execute(
    `SELECT cl.*, c.date_controle
     FROM controle_lignes cl
     JOIN controles_physiques c ON c.id = cl.controle_id
     WHERE c.magasin_id = ? AND cl.produit_id = ?
     ORDER BY c.created_at DESC LIMIT 1`,
    [magasinId, produitId]
  );
  return rows[0] || null;
};
