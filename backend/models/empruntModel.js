/**
 * empruntModel.js — Emprunts clients (crédit boutique), désormais un panier de
 * produits (emprunt_lignes) comme une vente. Montant toujours calculé côté
 * service, jamais saisi directement. La table est créée par database/schema.sql.
 */

const db = require('./db');

// ── Lecture ───────────────────────────────────────────────────

exports.getAll = async ({ statut = '', search = '' } = {}) => {
  let where  = '1=1';
  const params = [];

  if (statut) {
    where += ' AND e.statut = ?';
    params.push(statut);
  }
  if (search) {
    const like = `%${search}%`;
    where += ' AND (e.client_nom LIKE ? OR e.client_prenom LIKE ? OR e.client_telephone LIKE ?)';
    params.push(like, like, like);
  }

  const [rows] = await db.execute(
    `SELECT e.*,
            CONCAT(e.client_prenom, ' ', e.client_nom) AS client_fullname,
            u.username   AS createur,
            v.username   AS validateur,
            DATEDIFF(CURDATE(), e.date_echeance) AS jours_retard
     FROM emprunts e
     JOIN  users u ON u.id = e.created_by
     LEFT JOIN users v ON v.id = e.validated_by
     WHERE ${where}
     ORDER BY
       CASE e.statut WHEN 'EN_ATTENTE' THEN 0 WHEN 'ACTIF' THEN 1 ELSE 2 END,
       e.date_echeance ASC`,
    params
  );
  return rows;
};

exports.getById = async (id) => {
  const [rows] = await db.execute(
    `SELECT e.*,
            CONCAT(e.client_prenom, ' ', e.client_nom) AS client_fullname,
            u.username AS createur,
            v.username AS validateur,
            DATEDIFF(CURDATE(), e.date_echeance) AS jours_retard
     FROM emprunts e
     JOIN  users u ON u.id = e.created_by
     LEFT JOIN users v ON v.id = e.validated_by
     WHERE e.id = ? LIMIT 1`,
    [id]
  );
  if (!rows[0]) return null;

  const [lignes] = await db.execute(
    `SELECT el.*, p.nom AS produit_nom, p.duree_garantie_jours
     FROM emprunt_lignes el
     JOIN produits p ON p.id = el.produit_id
     WHERE el.emprunt_id = ?
     ORDER BY el.id ASC`,
    [id]
  );

  return { ...rows[0], lignes };
};

// ── Écriture (dans une transaction fournie par empruntService) ─

exports.insertEmprunt = async (conn, {
  client_prenom, client_nom, client_age, client_profession, client_adresse, client_telephone,
  montant_total, date_emprunt, date_echeance, taux_penalite, statut, validated_by, date_validation, notes, created_by,
}) => {
  const [result] = await conn.execute(
    `INSERT INTO emprunts
       (client_prenom, client_nom, client_age, client_profession, client_adresse, client_telephone,
        montant_total, date_emprunt, date_echeance, taux_penalite, statut, validated_by, date_validation, notes, created_by)
     VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
    [
      client_prenom, client_nom, client_age || null, client_profession || null,
      client_adresse || null, client_telephone || null,
      montant_total, date_emprunt, date_echeance, taux_penalite || 0, statut,
      validated_by, date_validation, notes || null, created_by,
    ]
  );
  return result.insertId;
};

exports.insertLigne = async (conn, { emprunt_id, produit_id, quantite, mode_vente, prix_unitaire, prix_total }) => {
  const [result] = await conn.execute(
    `INSERT INTO emprunt_lignes (emprunt_id, produit_id, quantite, mode_vente, prix_unitaire, prix_total)
     VALUES (?, ?, ?, ?, ?, ?)`,
    [emprunt_id, produit_id, quantite, mode_vente || 'DETAIL', prix_unitaire, prix_total]
  );
  return result.insertId;
};

// Édition libre : identité client + échéance/pénalité/notes seulement.
// Le panier (montant_total) est immuable après création — voir empruntService.
exports.update = async (id, {
  client_prenom, client_nom, client_age, client_profession, client_adresse, client_telephone,
  date_echeance, taux_penalite, notes,
}) => {
  const [result] = await db.execute(
    `UPDATE emprunts
     SET client_prenom=?, client_nom=?, client_age=?, client_profession=?,
         client_adresse=?, client_telephone=?, date_echeance=?, taux_penalite=?, notes=?
     WHERE id=? AND statut NOT IN ('SOLDE','ANNULE')`,
    [
      client_prenom, client_nom, client_age || null, client_profession || null,
      client_adresse || null, client_telephone || null,
      date_echeance, taux_penalite || 0, notes || null, id,
    ]
  );
  return result.affectedRows;
};

exports.valider = async (id, validated_by) => {
  const [result] = await db.execute(
    `UPDATE emprunts
     SET statut = 'ACTIF', validated_by = ?, date_validation = NOW()
     WHERE id = ? AND statut = 'EN_ATTENTE'`,
    [validated_by, id]
  );
  return result.affectedRows;
};

// Remboursement en un seul versement (pas de partiel) : montant_rembourse = montant_total.
exports.rembourser = async (id) => {
  const [result] = await db.execute(
    `UPDATE emprunts
     SET statut = 'SOLDE', montant_rembourse = montant_total, date_remboursement = NOW()
     WHERE id = ? AND statut = 'ACTIF'`,
    [id]
  );
  return result.affectedRows;
};

// Verrouille l'emprunt + ses lignes pour un refus/annulation (reversement du stock
// dans la même transaction que le changement de statut — voir empruntService).
exports.getByIdForUpdate = async (conn, id) => {
  const [rows] = await conn.execute('SELECT * FROM emprunts WHERE id = ? FOR UPDATE', [id]);
  if (!rows[0]) return null;
  const [lignes] = await conn.execute('SELECT * FROM emprunt_lignes WHERE emprunt_id = ? FOR UPDATE', [id]);
  return { ...rows[0], lignes };
};

exports.refuser = async (conn, id, { validated_by, notes }) => {
  const [result] = await conn.execute(
    `UPDATE emprunts
     SET statut = 'ANNULE', validated_by = ?, date_validation = NOW(), notes = ?
     WHERE id = ? AND statut = 'EN_ATTENTE'`,
    [validated_by, notes || null, id]
  );
  return result.affectedRows;
};

exports.annuler = async (conn, id) => {
  const [result] = await conn.execute(
    `UPDATE emprunts SET statut = 'ANNULE' WHERE id = ? AND statut NOT IN ('SOLDE','ANNULE')`,
    [id]
  );
  return result.affectedRows;
};

// ── Contribution au chiffre d'affaires (uniquement au remboursement intégral,
// datée par date_remboursement — jamais tant que l'emprunt n'est pas SOLDE) ──

exports.getCaJour = async () => {
  const [[row]] = await db.execute(
    `SELECT COUNT(*) AS count, COALESCE(SUM(montant_total), 0) AS revenue
     FROM emprunts WHERE statut = 'SOLDE' AND DATE(date_remboursement) = CURDATE()`
  );
  return row;
};

exports.getCaMois = async () => {
  const [[row]] = await db.execute(
    `SELECT COUNT(*) AS count, COALESCE(SUM(montant_total), 0) AS revenue
     FROM emprunts
     WHERE statut = 'SOLDE' AND MONTH(date_remboursement) = MONTH(NOW()) AND YEAR(date_remboursement) = YEAR(NOW())`
  );
  return row;
};

exports.getCaTotal = async () => {
  const [[row]] = await db.execute(
    `SELECT COUNT(*) AS count, COALESCE(SUM(montant_total), 0) AS revenue
     FROM emprunts WHERE statut = 'SOLDE'`
  );
  return row;
};

exports.getBeneficeJour = async () => {
  const [[row]] = await db.execute(
    `SELECT COALESCE(SUM(el.prix_total - el.quantite * COALESCE(
       CASE WHEN el.mode_vente = 'GROS' THEN p.prix_achat ELSE p.prix_achat / p.unites_par_gros END
     , 0)), 0) AS benefice
     FROM emprunt_lignes el
     JOIN emprunts e ON e.id = el.emprunt_id
     JOIN produits p ON p.id = el.produit_id
     WHERE e.statut = 'SOLDE' AND DATE(e.date_remboursement) = CURDATE()`
  );
  return row.benefice;
};

exports.getBeneficeMois = async () => {
  const [[row]] = await db.execute(
    `SELECT COALESCE(SUM(el.prix_total - el.quantite * COALESCE(
       CASE WHEN el.mode_vente = 'GROS' THEN p.prix_achat ELSE p.prix_achat / p.unites_par_gros END
     , 0)), 0) AS benefice
     FROM emprunt_lignes el
     JOIN emprunts e ON e.id = el.emprunt_id
     JOIN produits p ON p.id = el.produit_id
     WHERE e.statut = 'SOLDE' AND MONTH(e.date_remboursement) = MONTH(NOW()) AND YEAR(e.date_remboursement) = YEAR(NOW())`
  );
  return row.benefice;
};

exports.getEvolutionRembourse = async (jours = 30) => {
  const safeJours = parseInt(jours) || 30;
  const [rows] = await db.execute(
    `SELECT DATE(date_remboursement) AS jour, COUNT(*) AS nb_emprunts, COALESCE(SUM(montant_total), 0) AS revenue
     FROM emprunts
     WHERE statut = 'SOLDE' AND date_remboursement >= DATE_SUB(CURDATE(), INTERVAL ${safeJours} DAY)
     GROUP BY DATE(date_remboursement)
     ORDER BY jour ASC`
  );
  return rows;
};

// CA/bénéfice remboursés sur une période arbitraire (situation des magasins — boutique principale)
exports.getCaPeriode = async ({ dateDebut = '', dateFin = '' } = {}) => {
  let where = "statut = 'SOLDE'";
  const params = [];
  if (dateDebut) { where += ' AND DATE(date_remboursement) >= ?'; params.push(dateDebut); }
  if (dateFin)   { where += ' AND DATE(date_remboursement) <= ?'; params.push(dateFin); }

  const [[row]] = await db.execute(
    `SELECT COUNT(*) AS count, COALESCE(SUM(montant_total), 0) AS revenue FROM emprunts WHERE ${where}`,
    params
  );
  return row;
};

exports.getBeneficePeriode = async ({ dateDebut = '', dateFin = '' } = {}) => {
  let where = "e.statut = 'SOLDE'";
  const params = [];
  if (dateDebut) { where += ' AND DATE(e.date_remboursement) >= ?'; params.push(dateDebut); }
  if (dateFin)   { where += ' AND DATE(e.date_remboursement) <= ?'; params.push(dateFin); }

  const [[row]] = await db.execute(
    `SELECT COALESCE(SUM(el.prix_total - el.quantite * COALESCE(
       CASE WHEN el.mode_vente = 'GROS' THEN p.prix_achat ELSE p.prix_achat / p.unites_par_gros END
     , 0)), 0) AS benefice
     FROM emprunt_lignes el
     JOIN emprunts e ON e.id = el.emprunt_id
     JOIN produits p ON p.id = el.produit_id
     WHERE ${where}`,
    params
  );
  return row.benefice;
};

// Quantité de produits empruntés sur une période (tout emprunt non annulé, daté par
// date_emprunt — reflète le mouvement physique de stock, indépendamment du remboursement).
exports.getQuantitePeriode = async ({ dateDebut = '', dateFin = '' } = {}) => {
  let where = "e.statut != 'ANNULE'";
  const params = [];
  if (dateDebut) { where += ' AND e.date_emprunt >= ?'; params.push(dateDebut); }
  if (dateFin)   { where += ' AND e.date_emprunt <= ?'; params.push(dateFin); }

  const [[row]] = await db.execute(
    `SELECT COALESCE(SUM(el.quantite), 0) AS quantite
     FROM emprunt_lignes el
     JOIN emprunts e ON e.id = el.emprunt_id
     WHERE ${where}`,
    params
  );
  return row.quantite;
};

exports.getEvolutionRembourseParMois = async (mois = 12) => {
  const safeMois = parseInt(mois) || 12;
  const [rows] = await db.execute(
    `SELECT DATE_FORMAT(date_remboursement, '%Y-%m') AS mois, COUNT(*) AS nb_emprunts, COALESCE(SUM(montant_total), 0) AS revenue
     FROM emprunts
     WHERE statut = 'SOLDE' AND date_remboursement >= DATE_SUB(CURDATE(), INTERVAL ${safeMois} MONTH)
     GROUP BY DATE_FORMAT(date_remboursement, '%Y-%m')
     ORDER BY mois ASC`
  );
  return rows;
};

// ── Statistiques ─────────────────────────────────────────────

exports.getStats = async () => {
  const [[global]] = await db.execute(`
    SELECT
      COUNT(*)                                                            AS total,
      COUNT(CASE WHEN statut = 'EN_ATTENTE' THEN 1 END)                   AS en_attente,
      COUNT(CASE WHEN statut = 'ACTIF' THEN 1 END)                        AS en_cours,
      COUNT(CASE WHEN statut = 'SOLDE'  THEN 1 END)                       AS soldes,
      COUNT(CASE WHEN statut = 'ANNULE' THEN 1 END)                       AS annules,
      COALESCE(SUM(CASE WHEN statut = 'ACTIF' THEN montant_total END), 0) AS total_du,
      COALESCE(SUM(CASE WHEN statut = 'SOLDE' THEN montant_total END), 0) AS total_encaisse,
      COUNT(CASE WHEN statut = 'ACTIF' AND date_echeance < CURDATE() THEN 1 END) AS en_retard,
      COALESCE(SUM(CASE WHEN statut = 'ACTIF' AND date_echeance < CURDATE()
                         THEN montant_total END), 0)                      AS montant_retard
    FROM emprunts
  `);
  return global;
};
