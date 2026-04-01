/**
 * medicamentsController.js — CRUD médicaments
 */

const { validationResult } = require('express-validator');
const medicamentModel = require('../models/medicamentModel');
const db = require('../models/db');

exports.getAll = async (req, res, next) => {
  try {
    const { search = '', page = 1, limit = 20, categorie = '' } = req.query;
    const data = await medicamentModel.getAll({ search, page, limit, categorie });
    res.json(data);
  } catch (err) {
    next(err);
  }
};

exports.getCategories = async (req, res, next) => {
  try {
    const categories = await medicamentModel.getCategories();
    res.json(categories);
  } catch (err) {
    next(err);
  }
};

exports.getOne = async (req, res, next) => {
  try {
    const med = await medicamentModel.getById(req.params.id);
    if (!med) return res.status(404).json({ error: 'Médicament introuvable.' });
    res.json(med);
  } catch (err) {
    next(err);
  }
};

exports.create = async (req, res, next) => {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(422).json({ error: errors.array()[0].msg });
    }

    const { nom, categorie, description, prix, stock, stock_minimum, date_expiration } = req.body;
    const id = await medicamentModel.create({ nom, categorie, description, prix, stock, stock_minimum, date_expiration });
    res.status(201).json({ id, message: 'Médicament créé avec succès.' });
  } catch (err) {
    next(err);
  }
};

exports.update = async (req, res, next) => {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(422).json({ error: errors.array()[0].msg });
    }

    const { nom, categorie, description, prix, stock, stock_minimum, date_expiration } = req.body;
    const affected = await medicamentModel.update(req.params.id, {
      nom, categorie, description, prix, stock, stock_minimum, date_expiration,
    });

    if (!affected) return res.status(404).json({ error: 'Médicament introuvable.' });
    res.json({ message: 'Médicament mis à jour avec succès.' });
  } catch (err) {
    next(err);
  }
};

exports.softDelete = async (req, res, next) => {
  try {
    const affected = await medicamentModel.softDelete(req.params.id);
    if (!affected) return res.status(404).json({ error: 'Médicament introuvable.' });
    res.json({ message: 'Médicament supprimé avec succès.' });
  } catch (err) {
    next(err);
  }
};

// ── Détail complet d'un médicament ──────────────────────────────
exports.getDetail = async (req, res, next) => {
  try {
    const id = req.params.id;

    const med = await medicamentModel.getById(id);
    if (!med) return res.status(404).json({ error: 'Médicament introuvable.' });

    // Fournisseur lié
    let fournisseur = null;
    if (med.fournisseur_id) {
      const [fRows] = await db.execute(
        'SELECT id, nom, telephone, email, contact_principal FROM fournisseurs WHERE id = ? LIMIT 1',
        [med.fournisseur_id]
      );
      fournisseur = fRows[0] || null;
    }

    // Historique des ventes (50 dernières)
    const [historiqueVentes] = await db.execute(
      `SELECT v.id, v.quantite, v.prix_unitaire, v.prix_total, v.date_vente,
              u.username AS vendeur
       FROM ventes v
       JOIN users u ON v.vendeur_id = u.id
       WHERE v.medicament_id = ?
       ORDER BY v.date_vente DESC
       LIMIT 50`,
      [id]
    );

    // Statistiques de ventes
    const [[statsVentes]] = await db.execute(
      `SELECT COUNT(*) AS nb_ventes,
              COALESCE(SUM(quantite),   0) AS qt_totale_vendue,
              COALESCE(SUM(prix_total), 0) AS ca_total,
              COALESCE(AVG(prix_total), 0) AS panier_moyen
       FROM ventes WHERE medicament_id = ?`,
      [id]
    );

    // Ventes par utilisateur
    const [ventesParUser] = await db.execute(
      `SELECT u.username, COUNT(*) AS nb_ventes,
              SUM(v.quantite) AS qt_vendue, SUM(v.prix_total) AS ca
       FROM ventes v
       JOIN users u ON v.vendeur_id = u.id
       WHERE v.medicament_id = ?
       GROUP BY v.vendeur_id, u.username
       ORDER BY qt_vendue DESC`,
      [id]
    );

    // Évolution stock (ventes par mois sur 12 mois)
    const [evolutionMensuelle] = await db.execute(
      `SELECT DATE_FORMAT(date_vente,'%Y-%m') AS mois,
              SUM(quantite)   AS qt_vendue,
              SUM(prix_total) AS ca
       FROM ventes
       WHERE medicament_id = ?
         AND date_vente >= DATE_SUB(NOW(), INTERVAL 12 MONTH)
       GROUP BY DATE_FORMAT(date_vente,'%Y-%m')
       ORDER BY mois ASC`,
      [id]
    );

    // Dernières commandes fournisseur pour ce produit
    const [commandesFourn] = await db.execute(
      `SELECT c.reference, c.date_commande, c.statut, c.statut_paiement,
              cd.quantite_commandee, cd.quantite_recue, cd.prix_unitaire,
              f.nom AS fournisseur_nom
       FROM commandes_details cd
       JOIN commandes c ON cd.commande_id = c.id
       JOIN fournisseurs f ON c.fournisseur_id = f.id
       WHERE cd.medicament_id = ?
       ORDER BY c.date_commande DESC LIMIT 10`,
      [id]
    );

    res.json({
      medicament: med,
      fournisseur,
      statsVentes,
      historiqueVentes,
      ventesParUser,
      evolutionMensuelle,
      commandesFourn,
    });
  } catch (err) {
    next(err);
  }
};
