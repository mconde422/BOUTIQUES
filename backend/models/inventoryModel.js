/**
 * inventoryModel.js — Agrégations de ventes pour la fiche stock d'un produit
 */

const db = require('./db');

exports.getStatsVentes = async (produitId) => {
  const [[row]] = await db.execute(
    `SELECT COUNT(*) AS nb_ventes,
            COALESCE(SUM(quantite),   0) AS qt_totale_vendue,
            COALESCE(SUM(prix_total), 0) AS ca_total,
            COALESCE(AVG(prix_total), 0) AS panier_moyen
     FROM ventes WHERE produit_id = ?`,
    [produitId]
  );
  return row;
};

exports.getVentesParVendeur = async (produitId) => {
  const [rows] = await db.execute(
    `SELECT u.username, COUNT(*) AS nb_ventes,
            SUM(v.quantite) AS qt_vendue, SUM(v.prix_total) AS ca
     FROM ventes v
     JOIN transactions t ON v.transaction_id = t.id
     JOIN users u ON t.vendeur_id = u.id
     WHERE v.produit_id = ?
     GROUP BY t.vendeur_id, u.username
     ORDER BY qt_vendue DESC`,
    [produitId]
  );
  return rows;
};

exports.getHistoriqueVentes = async (produitId, limit = 50) => {
  const safeLimit = parseInt(limit) || 50;
  const [rows] = await db.execute(
    `SELECT v.id, v.quantite, v.prix_unitaire, v.prix_total, t.created_at AS date_vente, u.username AS vendeur
     FROM ventes v
     JOIN transactions t ON v.transaction_id = t.id
     JOIN users u ON t.vendeur_id = u.id
     WHERE v.produit_id = ?
     ORDER BY t.created_at DESC
     LIMIT ${safeLimit}`,
    [produitId]
  );
  return rows;
};

exports.getEvolutionMensuelle = async (produitId) => {
  const [rows] = await db.execute(
    `SELECT DATE_FORMAT(t.created_at,'%Y-%m') AS mois,
            SUM(v.quantite)   AS qt_vendue,
            SUM(v.prix_total) AS ca
     FROM ventes v
     JOIN transactions t ON v.transaction_id = t.id
     WHERE v.produit_id = ?
       AND t.created_at >= DATE_SUB(NOW(), INTERVAL 12 MONTH)
     GROUP BY DATE_FORMAT(t.created_at,'%Y-%m')
     ORDER BY mois ASC`,
    [produitId]
  );
  return rows;
};
