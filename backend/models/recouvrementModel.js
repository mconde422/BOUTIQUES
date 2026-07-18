/**
 * recouvrementModel.js — Requêtes SQL pour les recouvrements (en-tête)
 * et leurs lignes (produit, montant encaissé, mode gros/détail, quantité déduite).
 * Append-only : aucune fonction update/delete n'existe volontairement.
 */

const db = require('./db');

exports.insertRecouvrement = async (conn, { magasin_id, notes, created_by }) => {
  const [result] = await conn.execute(
    `INSERT INTO recouvrements (magasin_id, notes, created_by) VALUES (?, ?, ?)`,
    [magasin_id, notes || null, created_by]
  );
  return result.insertId;
};

exports.insertLigne = async (conn, {
  recouvrement_id, produit_id, montant_recouvre, mode_vente, prix_unitaire_fige, prix_achat_fige, unites_par_gros_fige, quantite_deduite,
}) => {
  const [result] = await conn.execute(
    `INSERT INTO recouvrement_lignes
       (recouvrement_id, produit_id, montant_recouvre, mode_vente, prix_unitaire_fige, prix_achat_fige, unites_par_gros_fige, quantite_deduite)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
    [recouvrement_id, produit_id, montant_recouvre, mode_vente, prix_unitaire_fige, prix_achat_fige, unites_par_gros_fige || 1, quantite_deduite]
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
       r.id, r.magasin_id, m.nom AS magasin_nom, r.notes, r.created_at, u.username AS created_by_name,
       (SELECT COUNT(*) FROM recouvrement_lignes WHERE recouvrement_id = r.id) AS nb_lignes,
       (SELECT COALESCE(SUM(montant_recouvre), 0) FROM recouvrement_lignes WHERE recouvrement_id = r.id) AS montant_total
     FROM recouvrements r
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
  const [rows] = await db.execute(
    `SELECT r.*, m.nom AS magasin_nom, u.username AS created_by_name
     FROM recouvrements r
     JOIN magasins m ON m.id = r.magasin_id
     JOIN users u ON r.created_by = u.id
     WHERE r.id = ? LIMIT 1`,
    [id]
  );
  if (!rows[0]) return null;

  const [lignes] = await db.execute(
    `SELECT rl.*, p.nom AS produit_nom
     FROM recouvrement_lignes rl
     JOIN produits p ON p.id = rl.produit_id
     WHERE rl.recouvrement_id = ?
     ORDER BY rl.id ASC`,
    [id]
  );

  return { ...rows[0], lignes };
};

// CA (somme des montants encaissés) et coût (pour le bénéfice) d'un magasin sur une période.
exports.getCaBeneficeByMagasin = async (magasinId, { dateDebut = '', dateFin = '' } = {}) => {
  let where = 'r.magasin_id = ?';
  const params = [magasinId];
  if (dateDebut) { where += ' AND r.created_at >= ?'; params.push(dateDebut); }
  if (dateFin)   { where += ' AND r.created_at <= ?'; params.push(`${dateFin} 23:59:59`); }

  const [[row]] = await db.execute(
    `SELECT
       COALESCE(SUM(rl.montant_recouvre), 0) AS ca,
       COALESCE(SUM(rl.quantite_deduite * COALESCE(
         CASE WHEN rl.mode_vente = 'GROS' THEN rl.prix_achat_fige ELSE rl.prix_achat_fige / rl.unites_par_gros_fige END
       , 0)), 0) AS cout,
       COALESCE(SUM(CASE WHEN rl.mode_vente = 'GROS' THEN rl.quantite_deduite * rl.unites_par_gros_fige ELSE rl.quantite_deduite END), 0) AS quantite_deduite_totale
     FROM recouvrement_lignes rl
     JOIN recouvrements r ON r.id = rl.recouvrement_id
     WHERE ${where}`,
    params
  );
  return row;
};
