/**
 * venteModel.js — Requêtes SQL pour les transactions (en-tête de ticket) et leurs lignes (ventes)
 */

const db = require('./db');

// ── Écriture (dans une transaction SQL fournie par le service) ─────────

exports.insertTransaction = async (conn, { numero_ticket, total, vendeur_id }) => {
  const [result] = await conn.execute(
    `INSERT INTO transactions (numero_ticket, total, vendeur_id) VALUES (?, ?, ?)`,
    [numero_ticket || null, total, vendeur_id]
  );
  return result.insertId;
};

exports.insertLigne = async (conn, { transaction_id, produit_id, quantite, mode_vente, prix_unitaire, prix_total }) => {
  const [result] = await conn.execute(
    `INSERT INTO ventes (transaction_id, produit_id, quantite, mode_vente, prix_unitaire, prix_total)
     VALUES (?, ?, ?, ?, ?, ?)`,
    [transaction_id, produit_id, quantite, mode_vente || 'DETAIL', prix_unitaire, prix_total]
  );
  return result.insertId;
};

// Compte les tickets déjà émis pour un préfixe donné, verrouillé dans la transaction en cours
exports.countTransactionsByPrefixWithConn = async (conn, prefix) => {
  const [[{ count }]] = await conn.execute(
    `SELECT COUNT(*) AS count FROM transactions WHERE numero_ticket LIKE ? FOR UPDATE`,
    [`${prefix}-%`]
  );
  return count;
};

// ── Lecture ──────────────────────────────────────────────────────────

exports.getTransactions = async ({ page = 1, limit = 20, search = '', dateDebut = '', dateFin = '', ticket = '', vendeurId = null } = {}) => {
  const safeLimit  = parseInt(limit)  || 20;
  const safePage   = parseInt(page)   || 1;
  const safeOffset = (safePage - 1) * safeLimit;

  let whereExtra = '1=1';
  const params = [];

  if (search) {
    whereExtra += ` AND (EXISTS (
      SELECT 1 FROM ventes v JOIN produits p ON v.produit_id = p.id
      WHERE v.transaction_id = t.id AND p.nom LIKE ?
    ) OR u.username LIKE ?)`;
    params.push(`%${search}%`, `%${search}%`);
  }
  if (dateDebut) { whereExtra += ' AND DATE(t.created_at) >= ?'; params.push(dateDebut); }
  if (dateFin)   { whereExtra += ' AND DATE(t.created_at) <= ?'; params.push(dateFin); }
  if (ticket)    { whereExtra += ' AND t.numero_ticket LIKE ?';  params.push(`%${ticket}%`); }
  if (vendeurId) { whereExtra += ' AND t.vendeur_id = ?';        params.push(vendeurId); }

  const [rows] = await db.execute(
    `SELECT SQL_CALC_FOUND_ROWS
       t.id, t.numero_ticket, t.total, t.created_at, u.username AS vendeur
     FROM transactions t
     JOIN users u ON t.vendeur_id = u.id
     WHERE ${whereExtra}
     ORDER BY t.created_at DESC
     LIMIT ${safeLimit} OFFSET ${safeOffset}`,
    params
  );

  const [[{ total }]] = await db.execute('SELECT FOUND_ROWS() AS total');
  return { rows, total };
};

// Détail d'une transaction : en-tête + lignes enrichies (garantie_eligible, quantite_deja_retournee)
exports.getTransactionById = async (id, vendeurId = null) => {
  let where = 't.id = ?';
  const params = [id];
  if (vendeurId) { where += ' AND t.vendeur_id = ?'; params.push(vendeurId); }

  const [tRows] = await db.execute(
    `SELECT t.id, t.numero_ticket, t.total, t.created_at, u.username AS vendeur
     FROM transactions t
     JOIN users u ON t.vendeur_id = u.id
     WHERE ${where} LIMIT 1`,
    params
  );
  if (!tRows[0]) return null;

  const [lignes] = await db.execute(
    `SELECT v.id, v.produit_id, v.quantite, v.mode_vente, v.prix_unitaire, v.prix_total,
            p.nom AS produit_nom, p.duree_garantie_jours,
            COALESCE((SELECT SUM(r.quantite) FROM retours r WHERE r.vente_id = v.id), 0) AS quantite_deja_retournee
     FROM ventes v
     JOIN produits p ON v.produit_id = p.id
     WHERE v.transaction_id = ?
     ORDER BY v.id ASC`,
    [id]
  );

  const maintenant = new Date();
  const dateTransaction = new Date(tRows[0].created_at);
  const lignesEnrichies = lignes.map((l) => {
    let garantie_eligible = false;
    if (l.duree_garantie_jours !== null) {
      const limite = new Date(dateTransaction);
      limite.setDate(limite.getDate() + l.duree_garantie_jours);
      garantie_eligible = maintenant <= limite;
    }
    return { ...l, garantie_eligible };
  });

  return { ...tRows[0], lignes: lignesEnrichies };
};

// ── Statistiques (dashboard, recettes) ───────────────────────────────

exports.getStatsJour = async () => {
  const [[row]] = await db.execute(
    `SELECT COUNT(*) AS count, COALESCE(SUM(total), 0) AS revenue
     FROM transactions WHERE DATE(created_at) = CURDATE()`
  );
  return row;
};

exports.getStatsMois = async () => {
  const [[row]] = await db.execute(
    `SELECT COUNT(*) AS count, COALESCE(SUM(total), 0) AS revenue
     FROM transactions WHERE MONTH(created_at) = MONTH(NOW()) AND YEAR(created_at) = YEAR(NOW())`
  );
  return row;
};

exports.getStatsTotal = async () => {
  const [[row]] = await db.execute(
    'SELECT COUNT(*) AS count, COALESCE(SUM(total), 0) AS revenue FROM transactions'
  );
  return row;
};

// CA/bénéfice/quantité sur une période arbitraire (situation des magasins — boutique principale)
exports.getCaPeriode = async ({ dateDebut = '', dateFin = '' } = {}) => {
  let where = '1=1';
  const params = [];
  if (dateDebut) { where += ' AND DATE(created_at) >= ?'; params.push(dateDebut); }
  if (dateFin)   { where += ' AND DATE(created_at) <= ?'; params.push(dateFin); }

  const [[row]] = await db.execute(
    `SELECT COUNT(*) AS count, COALESCE(SUM(total), 0) AS revenue FROM transactions WHERE ${where}`,
    params
  );
  return row;
};

exports.getBeneficePeriode = async ({ dateDebut = '', dateFin = '' } = {}) => {
  let where = '1=1';
  const params = [];
  if (dateDebut) { where += ' AND DATE(t.created_at) >= ?'; params.push(dateDebut); }
  if (dateFin)   { where += ' AND DATE(t.created_at) <= ?'; params.push(dateFin); }

  const [[row]] = await db.execute(
    `SELECT COALESCE(SUM(v.prix_total - v.quantite * COALESCE(
       CASE WHEN v.mode_vente = 'GROS' THEN p.prix_achat ELSE p.prix_achat / p.unites_par_gros END
     , 0)), 0) AS benefice
     FROM ventes v
     JOIN produits p ON v.produit_id = p.id
     JOIN transactions t ON v.transaction_id = t.id
     WHERE ${where}`,
    params
  );
  return row.benefice;
};

exports.getQuantiteVenduePeriode = async ({ dateDebut = '', dateFin = '' } = {}) => {
  let where = '1=1';
  const params = [];
  if (dateDebut) { where += ' AND DATE(t.created_at) >= ?'; params.push(dateDebut); }
  if (dateFin)   { where += ' AND DATE(t.created_at) <= ?'; params.push(dateFin); }

  const [[row]] = await db.execute(
    `SELECT COALESCE(SUM(v.quantite), 0) AS quantite
     FROM ventes v JOIN transactions t ON v.transaction_id = t.id
     WHERE ${where}`,
    params
  );
  return row.quantite;
};

exports.getTopProduits = async (limit = 5) => {
  const safeLimit = parseInt(limit) || 5;
  const [rows] = await db.execute(
    `SELECT p.id, p.nom, c.nom AS categorie,
            SUM(v.quantite) AS total_vendu,
            SUM(v.prix_total) AS chiffre_affaires,
            SUM(v.prix_total) - SUM(v.quantite * COALESCE(
              CASE WHEN v.mode_vente = 'GROS' THEN p.prix_achat ELSE p.prix_achat / p.unites_par_gros END
            , 0)) AS benefice
     FROM ventes v
     JOIN produits p ON v.produit_id = p.id
     JOIN categories c ON c.id = p.categorie_id
     GROUP BY v.produit_id, p.id, p.nom, c.nom
     ORDER BY total_vendu DESC
     LIMIT ${safeLimit}`
  );
  return rows;
};

exports.getMeilleurVendeur = async () => {
  const [rows] = await db.execute(
    `SELECT u.id, u.username,
            COUNT(t.id) AS nb_ventes,
            COALESCE(SUM(t.total), 0) AS chiffre_affaires
     FROM transactions t
     JOIN users u ON t.vendeur_id = u.id
     GROUP BY t.vendeur_id, u.id, u.username
     ORDER BY nb_ventes DESC
     LIMIT 1`
  );
  return rows[0] || null;
};

exports.getEvolutionVentesParMois = async (mois = 12) => {
  const safeMois = parseInt(mois) || 12;
  const [rows] = await db.execute(
    `SELECT DATE_FORMAT(created_at, '%Y-%m') AS mois,
            COUNT(*) AS nb_ventes,
            COALESCE(SUM(total), 0) AS revenue
     FROM transactions
     WHERE created_at >= DATE_SUB(CURDATE(), INTERVAL ${safeMois} MONTH)
     GROUP BY DATE_FORMAT(created_at, '%Y-%m')
     ORDER BY mois ASC`
  );
  return rows;
};

exports.getEvolutionVentes = async (jours = 30) => {
  const safeJours = parseInt(jours) || 30;
  const [rows] = await db.execute(
    `SELECT DATE(created_at) AS jour,
            COUNT(*) AS nb_ventes,
            COALESCE(SUM(total), 0) AS revenue
     FROM transactions
     WHERE created_at >= DATE_SUB(CURDATE(), INTERVAL ${safeJours} DAY)
     GROUP BY DATE(created_at)
     ORDER BY jour ASC`
  );
  return rows;
};

exports.getBeneficeJour = async () => {
  const [[row]] = await db.execute(
    `SELECT COALESCE(SUM(v.prix_total - v.quantite * COALESCE(
       CASE WHEN v.mode_vente = 'GROS' THEN p.prix_achat ELSE p.prix_achat / p.unites_par_gros END
     , 0)), 0) AS benefice
     FROM ventes v
     JOIN produits p ON v.produit_id = p.id
     JOIN transactions t ON v.transaction_id = t.id
     WHERE DATE(t.created_at) = CURDATE()`
  );
  return row.benefice;
};

exports.getBeneficeMois = async () => {
  const [[row]] = await db.execute(
    `SELECT COALESCE(SUM(v.prix_total - v.quantite * COALESCE(
       CASE WHEN v.mode_vente = 'GROS' THEN p.prix_achat ELSE p.prix_achat / p.unites_par_gros END
     , 0)), 0) AS benefice
     FROM ventes v
     JOIN produits p ON v.produit_id = p.id
     JOIN transactions t ON v.transaction_id = t.id
     WHERE MONTH(t.created_at) = MONTH(NOW()) AND YEAR(t.created_at) = YEAR(NOW())`
  );
  return row.benefice;
};
