/**
 * rapportsController.js — Génération de rapports dynamiques
 */

const db = require('../models/db');

// ── Rapport de ventes ──────────────────────────────────────────
exports.rapportVentes = async (req, res, next) => {
  try {
    const { dateDebut, dateFin, vendeur_id } = req.query;

    let where = '1=1';
    const params = [];

    if (dateDebut) { where += ' AND DATE(v.date_vente) >= ?'; params.push(dateDebut); }
    if (dateFin)   { where += ' AND DATE(v.date_vente) <= ?'; params.push(dateFin); }
    if (vendeur_id){ where += ' AND v.vendeur_id = ?';        params.push(parseInt(vendeur_id) || 0); }

    const [lignes] = await db.execute(
      `SELECT
         v.id, v.date_vente, v.quantite, v.prix_unitaire, v.prix_total,
         m.nom AS medicament, m.categorie,
         u.username AS vendeur
       FROM ventes v
       JOIN medicaments m ON v.medicament_id = m.id
       JOIN users u ON v.vendeur_id = u.id
       WHERE ${where}
       ORDER BY v.date_vente DESC`,
      params
    );

    const [[totaux]] = await db.execute(
      `SELECT COUNT(*) AS nb_ventes,
              COALESCE(SUM(v.prix_total), 0) AS chiffre_affaires,
              COALESCE(SUM(v.quantite), 0) AS nb_unites
       FROM ventes v
       WHERE ${where}`,
      params
    );

    const [parVendeur] = await db.execute(
      `SELECT u.username AS vendeur,
              COUNT(*) AS nb_ventes,
              COALESCE(SUM(v.prix_total), 0) AS chiffre_affaires
       FROM ventes v
       JOIN users u ON v.vendeur_id = u.id
       WHERE ${where}
       GROUP BY v.vendeur_id, u.username
       ORDER BY chiffre_affaires DESC`,
      params
    );

    const [parProduit] = await db.execute(
      `SELECT m.nom AS medicament, m.categorie,
              SUM(v.quantite) AS qt_vendue,
              SUM(v.prix_total) AS chiffre_affaires
       FROM ventes v
       JOIN medicaments m ON v.medicament_id = m.id
       WHERE ${where}
       GROUP BY v.medicament_id, m.nom, m.categorie
       ORDER BY chiffre_affaires DESC`,
      params
    );

    res.json({ lignes, totaux, parVendeur, parProduit });
  } catch (err) { next(err); }
};

// ── Rapport de stock ───────────────────────────────────────────
exports.rapportStock = async (req, res, next) => {
  try {
    const { categorie = '' } = req.query;

    const [medicaments] = await db.execute(
      `SELECT m.*, f.nom AS fournisseur_nom,
              CASE
                WHEN m.stock = 0             THEN 'RUPTURE'
                WHEN m.stock <= m.stock_minimum THEN 'FAIBLE'
                ELSE                              'OK'
              END AS statut_stock
       FROM medicaments m
       LEFT JOIN fournisseurs f ON m.fournisseur_id = f.id
       WHERE m.is_deleted = FALSE
         AND (? = '' OR m.categorie = ?)
       ORDER BY m.stock ASC, m.nom ASC`,
      [categorie, categorie]
    );

    const [[stats]] = await db.execute(
      `SELECT
         COUNT(*) AS total_produits,
         SUM(CASE WHEN stock = 0 THEN 1 ELSE 0 END) AS en_rupture,
         SUM(CASE WHEN stock > 0 AND stock <= stock_minimum THEN 1 ELSE 0 END) AS stock_faible,
         SUM(CASE WHEN stock > stock_minimum THEN 1 ELSE 0 END) AS stock_ok,
         COALESCE(SUM(stock * prix), 0) AS valeur_totale_stock
       FROM medicaments WHERE is_deleted = FALSE`
    );

    res.json({ medicaments, stats });
  } catch (err) { next(err); }
};

// ── Rapport d'expirations ──────────────────────────────────────
exports.rapportExpirations = async (req, res, next) => {
  try {
    const { jours = 90 } = req.query;
    const safeJours = parseInt(jours) || 90;

    const [expires] = await db.execute(
      `SELECT m.*, f.nom AS fournisseur_nom,
              DATEDIFF(m.date_expiration, CURDATE()) AS jours_restants
       FROM medicaments m
       LEFT JOIN fournisseurs f ON m.fournisseur_id = f.id
       WHERE m.is_deleted = FALSE
         AND m.date_expiration IS NOT NULL
         AND m.date_expiration <= DATE_ADD(CURDATE(), INTERVAL ${safeJours} DAY)
       ORDER BY m.date_expiration ASC`
    );

    const expires_passees = expires.filter(m => m.jours_restants < 0);
    const expires_proches = expires.filter(m => m.jours_restants >= 0);

    res.json({ expires_passees, expires_proches });
  } catch (err) { next(err); }
};

// ── Rapport financier ──────────────────────────────────────────
exports.rapportFinancier = async (req, res, next) => {
  try {
    const { dateDebut, dateFin } = req.query;

    let where = '1=1';
    const params = [];
    if (dateDebut) { where += ' AND DATE(date_vente) >= ?'; params.push(dateDebut); }
    if (dateFin)   { where += ' AND DATE(date_vente) <= ?'; params.push(dateFin); }

    const [parJour] = await db.execute(
      `SELECT DATE(date_vente) AS jour,
              COUNT(*) AS nb_ventes,
              SUM(prix_total) AS ca,
              SUM(quantite)   AS unites
       FROM ventes WHERE ${where}
       GROUP BY DATE(date_vente)
       ORDER BY jour ASC`,
      params
    );

    const [parMois] = await db.execute(
      `SELECT DATE_FORMAT(date_vente, '%Y-%m') AS mois,
              COUNT(*) AS nb_ventes,
              SUM(prix_total) AS ca
       FROM ventes WHERE ${where}
       GROUP BY DATE_FORMAT(date_vente, '%Y-%m')
       ORDER BY mois ASC`,
      params
    );

    const [[totaux]] = await db.execute(
      `SELECT COUNT(*) AS nb_ventes,
              COALESCE(SUM(prix_total), 0) AS ca_total,
              COALESCE(AVG(prix_total), 0) AS panier_moyen,
              COALESCE(MAX(prix_total), 0) AS max_vente
       FROM ventes WHERE ${where}`,
      params
    );

    // Commandes dues (dettes fournisseurs)
    const [[dettes]] = await db.execute(
      `SELECT COALESCE(SUM(montant_total - montant_paye), 0) AS total_du
       FROM commandes WHERE statut != 'ANNULEE' AND statut_paiement != 'PAYE'`
    );

    res.json({ parJour, parMois, totaux, dettes });
  } catch (err) { next(err); }
};

// ── Rapport produits (performances) ───────────────────────────
exports.rapportProduits = async (req, res, next) => {
  try {
    const { dateDebut, dateFin } = req.query;
    let where = '1=1';
    const params = [];
    if (dateDebut) { where += ' AND DATE(v.date_vente) >= ?'; params.push(dateDebut); }
    if (dateFin)   { where += ' AND DATE(v.date_vente) <= ?'; params.push(dateFin); }

    const [topVentes] = await db.execute(
      `SELECT m.nom, m.categorie, m.prix,
              COUNT(v.id) AS nb_ventes,
              COALESCE(SUM(v.quantite),   0) AS qt_vendue,
              COALESCE(SUM(v.prix_total), 0) AS ca
       FROM medicaments m
       LEFT JOIN ventes v ON v.medicament_id = m.id AND ${where}
       WHERE m.is_deleted = FALSE
       GROUP BY m.id, m.nom, m.categorie, m.prix
       ORDER BY qt_vendue DESC`,
      params
    );

    const [parCategorie] = await db.execute(
      `SELECT m.categorie,
              COUNT(DISTINCT m.id)        AS nb_produits,
              COALESCE(SUM(v.quantite),   0) AS qt_vendue,
              COALESCE(SUM(v.prix_total), 0) AS ca
       FROM medicaments m
       LEFT JOIN ventes v ON v.medicament_id = m.id AND ${where}
       WHERE m.is_deleted = FALSE AND m.categorie IS NOT NULL
       GROUP BY m.categorie
       ORDER BY ca DESC`,
      params
    );

    const [[totaux]] = await db.execute(
      `SELECT COUNT(DISTINCT m.id) AS nb_produits,
              COUNT(DISTINCT m.categorie) AS nb_categories,
              SUM(m.stock) AS stock_total,
              SUM(m.stock * m.prix) AS valeur_stock
       FROM medicaments m WHERE m.is_deleted = FALSE`
    );

    res.json({ topVentes, parCategorie, totaux });
  } catch (err) { next(err); }
};

// ── Rapport fournisseurs ───────────────────────────────────────
exports.rapportFournisseurs = async (req, res, next) => {
  try {
    const [fournisseurs] = await db.execute(
      `SELECT f.*,
              COUNT(DISTINCT m.id) AS nb_produits,
              COUNT(DISTINCT c.id) AS nb_commandes,
              COALESCE(SUM(c.montant_total), 0)                     AS total_achats,
              COALESCE(SUM(c.montant_paye),  0)                     AS total_paye,
              COALESCE(SUM(c.montant_total) - SUM(c.montant_paye), 0) AS montant_du
       FROM fournisseurs f
       LEFT JOIN medicaments m ON m.fournisseur_id = f.id AND m.is_deleted = FALSE
       LEFT JOIN commandes   c ON c.fournisseur_id = f.id AND c.statut != 'ANNULEE'
       WHERE f.is_active = TRUE
       GROUP BY f.id
       ORDER BY total_achats DESC`
    );

    res.json({ fournisseurs });
  } catch (err) { next(err); }
};

// ── Rapport par vendeur ────────────────────────────────────────
exports.rapportVendeurs = async (req, res, next) => {
  try {
    const { dateDebut, dateFin } = req.query;

    let where = '1=1';
    const params = [];
    if (dateDebut) { where += ' AND DATE(v.date_vente) >= ?'; params.push(dateDebut); }
    if (dateFin)   { where += ' AND DATE(v.date_vente) <= ?'; params.push(dateFin); }

    const [vendeurs] = await db.execute(
      `SELECT u.id, u.username, u.role,
              COUNT(v.id)                    AS nb_ventes,
              COALESCE(SUM(v.prix_total), 0) AS chiffre_affaires,
              COALESCE(SUM(v.quantite), 0)   AS unites_vendues,
              COALESCE(AVG(v.prix_total), 0) AS panier_moyen,
              MIN(v.date_vente)              AS premiere_vente,
              MAX(v.date_vente)              AS derniere_vente
       FROM users u
       LEFT JOIN ventes v ON v.vendeur_id = u.id AND ${where}
       GROUP BY u.id, u.username, u.role
       ORDER BY chiffre_affaires DESC`,
      params
    );

    res.json({ vendeurs });
  } catch (err) { next(err); }
};
