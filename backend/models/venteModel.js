/**
 * venteModel.js — Requêtes SQL pour la table ventes
 */

const db = require('./db');

exports.getAll = async ({ page = 1, limit = 20, search = '', dateDebut = '', dateFin = '' } = {}) => {
  const safeLimit  = parseInt(limit)  || 20;
  const safePage   = parseInt(page)   || 1;
  const safeOffset = (safePage - 1) * safeLimit;
  const like       = `%${search}%`;

  let whereExtra = '';
  const params   = [like, like];

  if (dateDebut) {
    whereExtra += ' AND DATE(v.date_vente) >= ?';
    params.push(dateDebut);
  }
  if (dateFin) {
    whereExtra += ' AND DATE(v.date_vente) <= ?';
    params.push(dateFin);
  }

  const [rows] = await db.execute(
    `SELECT SQL_CALC_FOUND_ROWS
       v.id, v.quantite, v.prix_unitaire, v.prix_total, v.date_vente,
       m.nom AS medicament_nom, m.categorie,
       u.username AS vendeur
     FROM ventes v
     JOIN medicaments m ON v.medicament_id = m.id
     JOIN users u ON v.vendeur_id = u.id
     WHERE (m.nom LIKE ? OR u.username LIKE ?)
     ${whereExtra}
     ORDER BY v.date_vente DESC
     LIMIT ${safeLimit} OFFSET ${safeOffset}`,
    params
  );

  const [[{ total }]] = await db.execute('SELECT FOUND_ROWS() AS total');
  return { rows, total };
};

exports.getById = async (id) => {
  const [rows] = await db.execute(
    `SELECT v.*, m.nom AS medicament_nom, u.username AS vendeur
     FROM ventes v
     JOIN medicaments m ON v.medicament_id = m.id
     JOIN users u ON v.vendeur_id = u.id
     WHERE v.id = ? LIMIT 1`,
    [id]
  );
  return rows[0] || null;
};

exports.createWithConn = async (conn, { medicament_id, quantite, prix_unitaire, prix_total, vendeur_id }) => {
  const [result] = await conn.execute(
    `INSERT INTO ventes (medicament_id, quantite, prix_unitaire, prix_total, vendeur_id)
     VALUES (?, ?, ?, ?, ?)`,
    [medicament_id, quantite, prix_unitaire, prix_total, vendeur_id]
  );
  return result.insertId;
};

exports.getStatsJour = async () => {
  const [[row]] = await db.execute(
    `SELECT COUNT(*) AS count, COALESCE(SUM(prix_total), 0) AS revenue
     FROM ventes
     WHERE DATE(date_vente) = CURDATE()`
  );
  return row;
};

exports.getStatsMois = async () => {
  const [[row]] = await db.execute(
    `SELECT COUNT(*) AS count, COALESCE(SUM(prix_total), 0) AS revenue
     FROM ventes
     WHERE MONTH(date_vente) = MONTH(NOW()) AND YEAR(date_vente) = YEAR(NOW())`
  );
  return row;
};

exports.getStatsTotal = async () => {
  const [[row]] = await db.execute(
    'SELECT COUNT(*) AS count, COALESCE(SUM(prix_total), 0) AS revenue FROM ventes'
  );
  return row;
};

exports.getTopProduits = async (limit = 5) => {
  const safeLimit = parseInt(limit) || 5;
  const [rows] = await db.execute(
    `SELECT m.id, m.nom, m.categorie,
            SUM(v.quantite) AS total_vendu,
            SUM(v.prix_total) AS chiffre_affaires
     FROM ventes v
     JOIN medicaments m ON v.medicament_id = m.id
     GROUP BY v.medicament_id, m.id, m.nom, m.categorie
     ORDER BY total_vendu DESC
     LIMIT ${safeLimit}`
  );
  return rows;
};

exports.getMeilleurVendeur = async () => {
  const [rows] = await db.execute(
    `SELECT u.id, u.username,
            COUNT(v.id) AS nb_ventes,
            COALESCE(SUM(v.prix_total), 0) AS chiffre_affaires
     FROM ventes v
     JOIN users u ON v.vendeur_id = u.id
     GROUP BY v.vendeur_id, u.id, u.username
     ORDER BY nb_ventes DESC
     LIMIT 1`
  );
  return rows[0] || null;
};

exports.getEvolutionVentes = async (jours = 30) => {
  const safeJours = parseInt(jours) || 30;
  const [rows] = await db.execute(
    `SELECT DATE(date_vente) AS jour,
            COUNT(*) AS nb_ventes,
            COALESCE(SUM(prix_total), 0) AS revenue
     FROM ventes
     WHERE date_vente >= DATE_SUB(CURDATE(), INTERVAL ${safeJours} DAY)
     GROUP BY DATE(date_vente)
     ORDER BY jour ASC`
  );
  return rows;
};
