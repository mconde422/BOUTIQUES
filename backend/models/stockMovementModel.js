/**
 * stockMovementModel.js — Requêtes SQL pour les mouvements de stock
 */

const db = require('./db');

exports.insertMovement = async (conn, {
  produit_id, magasin_id, type, delta, motif, user_id, controle_ligne_id = null,
}) => {
  const [result] = await conn.execute(
    `INSERT INTO mouvements_stock (produit_id, magasin_id, type, delta, motif, user_id, controle_ligne_id)
     VALUES (?, ?, ?, ?, ?, ?, ?)`,
    [produit_id, magasin_id, type, delta, motif || null, user_id, controle_ligne_id]
  );
  return result.insertId;
};

exports.getRecentByProduit = async (produitId, limit = 20) => {
  const safeLimit = parseInt(limit) || 20;
  const [rows] = await db.execute(
    `SELECT m.id, m.type, m.delta, m.motif, m.created_at, u.username AS user
     FROM mouvements_stock m
     JOIN users u ON m.user_id = u.id
     WHERE m.produit_id = ?
     ORDER BY m.created_at DESC
     LIMIT ${safeLimit}`,
    [produitId]
  );
  return rows;
};
