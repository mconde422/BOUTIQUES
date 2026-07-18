/**
 * rapportsController.js — Génération de rapports dynamiques
 */

const db = require('../models/db');
const situationMagasinsService = require('../services/situationMagasinsService');

// Id figé de la boutique principale (voir services/magasinService.js::getPrincipaleId).
// Ces rapports portent sur le stock temps réel de la caisse, propre à la boutique principale.
const PRINCIPALE_ID = 1;

// ── Rapport de ventes ──────────────────────────────────────────
exports.rapportVentes = async (req, res, next) => {
  try {
    const { dateDebut, dateFin, vendeur_id } = req.query;

    let where = '1=1';
    const params = [];

    if (dateDebut) { where += ' AND DATE(t.created_at) >= ?'; params.push(dateDebut); }
    if (dateFin)   { where += ' AND DATE(t.created_at) <= ?'; params.push(dateFin); }
    if (vendeur_id){ where += ' AND t.vendeur_id = ?';        params.push(parseInt(vendeur_id) || 0); }

    const [lignes] = await db.execute(
      `SELECT
         v.id, t.created_at AS date_vente, v.quantite, v.prix_unitaire, v.prix_total,
         p.nom AS produit, c.nom AS categorie,
         u.username AS vendeur
       FROM ventes v
       JOIN transactions t ON v.transaction_id = t.id
       JOIN produits p ON v.produit_id = p.id
       JOIN categories c ON c.id = p.categorie_id
       JOIN users u ON t.vendeur_id = u.id
       WHERE ${where}
       ORDER BY t.created_at DESC`,
      params
    );

    const [[totaux]] = await db.execute(
      `SELECT COUNT(DISTINCT t.id) AS nb_ventes,
              COALESCE(SUM(v.prix_total), 0) AS chiffre_affaires,
              COALESCE(SUM(v.quantite), 0) AS nb_unites
       FROM ventes v JOIN transactions t ON v.transaction_id = t.id
       WHERE ${where}`,
      params
    );

    const [parVendeur] = await db.execute(
      `SELECT u.username AS vendeur,
              COUNT(DISTINCT t.id) AS nb_ventes,
              COALESCE(SUM(v.prix_total), 0) AS chiffre_affaires
       FROM ventes v
       JOIN transactions t ON v.transaction_id = t.id
       JOIN users u ON t.vendeur_id = u.id
       WHERE ${where}
       GROUP BY t.vendeur_id, u.username
       ORDER BY chiffre_affaires DESC`,
      params
    );

    const [parProduit] = await db.execute(
      `SELECT p.nom AS produit, c.nom AS categorie,
              SUM(v.quantite) AS qt_vendue,
              SUM(v.prix_total) AS chiffre_affaires
       FROM ventes v
       JOIN transactions t ON v.transaction_id = t.id
       JOIN produits p ON v.produit_id = p.id
       JOIN categories c ON c.id = p.categorie_id
       WHERE ${where}
       GROUP BY v.produit_id, p.nom, c.nom
       ORDER BY chiffre_affaires DESC`,
      params
    );

    res.json({ lignes, totaux, parVendeur, parProduit });
  } catch (err) { next(err); }
};

// ── Rapport de stock ───────────────────────────────────────────
exports.rapportStock = async (req, res, next) => {
  try {
    const { categorie_id = '' } = req.query;

    const [produits] = await db.execute(
      `SELECT p.*, COALESCE(sm.quantite, 0) AS stock, c.nom AS categorie, f.nom AS fournisseur_nom,
              CASE
                WHEN COALESCE(sm.quantite, 0) = 0                THEN 'RUPTURE'
                WHEN COALESCE(sm.quantite, 0) <= p.stock_minimum THEN 'FAIBLE'
                ELSE                                                   'OK'
              END AS statut_stock
       FROM produits p
       JOIN categories c ON c.id = p.categorie_id
       LEFT JOIN fournisseurs f ON p.fournisseur_id = f.id
       LEFT JOIN stock_magasin sm ON sm.produit_id = p.id AND sm.magasin_id = ${PRINCIPALE_ID}
       WHERE p.is_deleted = FALSE
         AND (? = '' OR p.categorie_id = ?)
       ORDER BY stock ASC, p.nom ASC`,
      [categorie_id, categorie_id]
    );

    const [[stats]] = await db.execute(
      `SELECT
         COUNT(*) AS total_produits,
         SUM(CASE WHEN COALESCE(sm.quantite, 0) = 0 THEN 1 ELSE 0 END) AS en_rupture,
         SUM(CASE WHEN COALESCE(sm.quantite, 0) > 0 AND COALESCE(sm.quantite, 0) <= p.stock_minimum THEN 1 ELSE 0 END) AS stock_faible,
         SUM(CASE WHEN COALESCE(sm.quantite, 0) > p.stock_minimum THEN 1 ELSE 0 END) AS stock_ok,
         COALESCE(SUM(COALESCE(sm.quantite, 0) * p.prix_vente_gros), 0) AS valeur_totale_stock
       FROM produits p
       LEFT JOIN stock_magasin sm ON sm.produit_id = p.id AND sm.magasin_id = ${PRINCIPALE_ID}
       WHERE p.is_deleted = FALSE`
    );

    res.json({ produits, stats });
  } catch (err) { next(err); }
};

// ── Rapport d'expirations ──────────────────────────────────────
exports.rapportExpirations = async (req, res, next) => {
  try {
    const { jours = 90 } = req.query;
    const safeJours = parseInt(jours) || 90;

    const [expires] = await db.execute(
      `SELECT p.*, f.nom AS fournisseur_nom,
              DATEDIFF(p.date_expiration, CURDATE()) AS jours_restants
       FROM produits p
       LEFT JOIN fournisseurs f ON p.fournisseur_id = f.id
       WHERE p.is_deleted = FALSE
         AND p.date_expiration IS NOT NULL
         AND p.date_expiration <= DATE_ADD(CURDATE(), INTERVAL ${safeJours} DAY)
       ORDER BY p.date_expiration ASC`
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
    if (dateDebut) { where += ' AND DATE(t.created_at) >= ?'; params.push(dateDebut); }
    if (dateFin)   { where += ' AND DATE(t.created_at) <= ?'; params.push(dateFin); }

    const [parJour] = await db.execute(
      `SELECT DATE(t.created_at) AS jour,
              COUNT(DISTINCT t.id) AS nb_ventes,
              SUM(v.prix_total) AS ca,
              SUM(v.quantite)   AS unites
       FROM ventes v JOIN transactions t ON v.transaction_id = t.id
       WHERE ${where}
       GROUP BY DATE(t.created_at)
       ORDER BY jour ASC`,
      params
    );

    const [parMois] = await db.execute(
      `SELECT DATE_FORMAT(t.created_at, '%Y-%m') AS mois,
              COUNT(DISTINCT t.id) AS nb_ventes,
              SUM(v.prix_total) AS ca
       FROM ventes v JOIN transactions t ON v.transaction_id = t.id
       WHERE ${where}
       GROUP BY DATE_FORMAT(t.created_at, '%Y-%m')
       ORDER BY mois ASC`,
      params
    );

    const [[totaux]] = await db.execute(
      `SELECT COUNT(DISTINCT t.id) AS nb_ventes,
              COALESCE(SUM(v.prix_total), 0) AS ca_total,
              COALESCE(SUM(v.prix_total) / NULLIF(COUNT(DISTINCT t.id), 0), 0) AS panier_moyen,
              COALESCE(MAX(t.total), 0) AS max_vente
       FROM ventes v JOIN transactions t ON v.transaction_id = t.id
       WHERE ${where}`,
      params
    );

    // Commandes dues (dettes fournisseurs)
    const [[dettes]] = await db.execute(
      `SELECT COALESCE(SUM(montant_total - montant_paye), 0) AS total_du
       FROM commandes_fournisseur WHERE statut != 'ANNULEE' AND statut_paiement != 'PAYE'`
    );

    res.json({ parJour, parMois, totaux, dettes });
  } catch (err) { next(err); }
};

// ── Rapport produits (performances) ───────────────────────────
exports.rapportProduits = async (req, res, next) => {
  try {
    const { dateDebut, dateFin } = req.query;
    // Condition utilisée dans un EXISTS sur transactions, pour filtrer les ventes par date
    // sans casser la cardinalité du LEFT JOIN produits->ventes (fan-out).
    let dateCondition = 't.id = v.transaction_id';
    const params = [];
    if (dateDebut) { dateCondition += ' AND DATE(t.created_at) >= ?'; params.push(dateDebut); }
    if (dateFin)   { dateCondition += ' AND DATE(t.created_at) <= ?'; params.push(dateFin); }

    const [topVentes] = await db.execute(
      `SELECT p.nom, c.nom AS categorie, p.prix_vente_gros, p.prix_vente_detail,
              COUNT(v.id) AS nb_ventes,
              COALESCE(SUM(v.quantite),   0) AS qt_vendue,
              COALESCE(SUM(v.prix_total), 0) AS ca
       FROM produits p
       JOIN categories c ON c.id = p.categorie_id
       LEFT JOIN ventes v ON v.produit_id = p.id AND EXISTS (SELECT 1 FROM transactions t WHERE ${dateCondition})
       WHERE p.is_deleted = FALSE
       GROUP BY p.id, p.nom, c.nom, p.prix_vente_gros, p.prix_vente_detail
       ORDER BY qt_vendue DESC`,
      params
    );

    const [parCategorie] = await db.execute(
      `SELECT c.nom AS categorie,
              COUNT(DISTINCT p.id)        AS nb_produits,
              COALESCE(SUM(v.quantite),   0) AS qt_vendue,
              COALESCE(SUM(v.prix_total), 0) AS ca
       FROM produits p
       JOIN categories c ON c.id = p.categorie_id
       LEFT JOIN ventes v ON v.produit_id = p.id AND EXISTS (SELECT 1 FROM transactions t WHERE ${dateCondition})
       WHERE p.is_deleted = FALSE
       GROUP BY c.id, c.nom
       ORDER BY ca DESC`,
      params
    );

    const [[totaux]] = await db.execute(
      `SELECT COUNT(DISTINCT p.id) AS nb_produits,
              COUNT(DISTINCT p.categorie_id) AS nb_categories,
              SUM(COALESCE(sm.quantite, 0)) AS stock_total,
              SUM(COALESCE(sm.quantite, 0) * p.prix_vente_gros) AS valeur_stock
       FROM produits p
       LEFT JOIN stock_magasin sm ON sm.produit_id = p.id AND sm.magasin_id = ${PRINCIPALE_ID}
       WHERE p.is_deleted = FALSE`
    );

    res.json({ topVentes, parCategorie, totaux });
  } catch (err) { next(err); }
};

// ── Rapport fournisseurs ───────────────────────────────────────
exports.rapportFournisseurs = async (req, res, next) => {
  try {
    const [fournisseurs] = await db.execute(
      `SELECT f.*,
              COUNT(DISTINCT p.id) AS nb_produits,
              COUNT(DISTINCT c.id) AS nb_commandes,
              COALESCE(SUM(c.montant_total), 0)                     AS total_achats,
              COALESCE(SUM(c.montant_paye),  0)                     AS total_paye,
              COALESCE(SUM(c.montant_total) - SUM(c.montant_paye), 0) AS montant_du
       FROM fournisseurs f
       LEFT JOIN produits p ON p.fournisseur_id = f.id AND p.is_deleted = FALSE
       LEFT JOIN commandes_fournisseur c ON c.fournisseur_id = f.id AND c.statut != 'ANNULEE'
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
    if (dateDebut) { where += ' AND DATE(t.created_at) >= ?'; params.push(dateDebut); }
    if (dateFin)   { where += ' AND DATE(t.created_at) <= ?'; params.push(dateFin); }

    const [vendeurs] = await db.execute(
      `SELECT u.id, u.username, u.role,
              COUNT(DISTINCT t.id)           AS nb_ventes,
              COALESCE(SUM(v.prix_total), 0) AS chiffre_affaires,
              COALESCE(SUM(v.quantite), 0)   AS unites_vendues,
              COALESCE(SUM(v.prix_total) / NULLIF(COUNT(DISTINCT t.id), 0), 0) AS panier_moyen,
              MIN(t.created_at)              AS premiere_vente,
              MAX(t.created_at)              AS derniere_vente
       FROM users u
       LEFT JOIN transactions t ON t.vendeur_id = u.id AND ${where}
       LEFT JOIN ventes v ON v.transaction_id = t.id
       GROUP BY u.id, u.username, u.role
       ORDER BY chiffre_affaires DESC`,
      params
    );

    res.json({ vendeurs });
  } catch (err) { next(err); }
};

// ── Situation des magasins (rapport dédié, aucun filtre sur les autres rapports) ──
exports.rapportSituationMagasins = async (req, res, next) => {
  try {
    const { dateDebut = '', dateFin = '' } = req.query;
    const situations = await situationMagasinsService.getSituationGlobale({ dateDebut, dateFin });
    res.json({ situations });
  } catch (err) { next(err); }
};
