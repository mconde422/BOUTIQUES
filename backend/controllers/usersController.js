/**
 * usersController.js — Gestion des utilisateurs (ADMIN)
 */

const bcrypt = require('bcryptjs');
const { validationResult } = require('express-validator');
const userModel      = require('../models/userModel');
const connexionModel = require('../models/connexionModel');
const db             = require('../models/db');

exports.getAll = async (req, res, next) => {
  try {
    const users = await userModel.getAll();
    res.json(users);
  } catch (err) {
    next(err);
  }
};

exports.getOne = async (req, res, next) => {
  try {
    const user = await userModel.findById(req.params.id);
    if (!user) return res.status(404).json({ error: 'Utilisateur introuvable.' });
    res.json(user);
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

    const { username, password, role } = req.body;

    // Vérifier unicité
    const existing = await userModel.findByUsername(username);
    if (existing) {
      return res.status(409).json({ error: 'Ce nom d\'utilisateur est déjà pris.' });
    }

    const hash = await bcrypt.hash(password, 10);
    const id   = await userModel.create({ username, password: hash, role });
    res.status(201).json({ id, message: 'Utilisateur créé avec succès.' });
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

    const { username, role, password } = req.body;
    const userId = parseInt(req.params.id);

    // Empêcher de rétrograder le dernier admin
    if (role !== 'ADMIN') {
      const target = await userModel.findById(userId);
      if (target && target.role === 'ADMIN') {
        const nbAdmins = await userModel.countAdmins();
        if (nbAdmins <= 1) {
          return res.status(400).json({ error: 'Impossible de rétrograder le dernier administrateur.' });
        }
      }
    }

    const updateData = { username, role };
    if (password) {
      updateData.password = await bcrypt.hash(password, 10);
    }

    const affected = await userModel.update(userId, updateData);
    if (!affected) return res.status(404).json({ error: 'Utilisateur introuvable.' });
    res.json({ message: 'Utilisateur mis à jour.' });
  } catch (err) {
    next(err);
  }
};

exports.remove = async (req, res, next) => {
  try {
    const userId = parseInt(req.params.id);

    // Empêcher auto-suppression
    if (userId === req.user.id) {
      return res.status(400).json({ error: 'Vous ne pouvez pas supprimer votre propre compte.' });
    }

    // Empêcher suppression du dernier admin
    const target = await userModel.findById(userId);
    if (target && target.role === 'ADMIN') {
      const nbAdmins = await userModel.countAdmins();
      if (nbAdmins <= 1) {
        return res.status(400).json({ error: 'Impossible de supprimer le dernier administrateur.' });
      }
    }

    const affected = await userModel.remove(userId);
    if (!affected) return res.status(404).json({ error: 'Utilisateur introuvable.' });
    res.json({ message: 'Utilisateur supprimé.' });
  } catch (err) {
    next(err);
  }
};

// ── Profil complet d'un utilisateur ─────────────────────────────
exports.getStats = async (req, res, next) => {
  try {
    const userId = parseInt(req.params.id);

    const user = await userModel.findById(userId);
    if (!user) return res.status(404).json({ error: 'Utilisateur introuvable.' });

    // Statistiques de ventes globales
    const [[statsVentes]] = await db.execute(
      `SELECT COUNT(*) AS nb_ventes,
              COALESCE(SUM(prix_total), 0) AS chiffre_affaires,
              COALESCE(SUM(quantite),   0) AS unites_vendues,
              COALESCE(AVG(prix_total), 0) AS panier_moyen,
              MIN(date_vente)              AS premiere_vente,
              MAX(date_vente)              AS derniere_vente
       FROM ventes WHERE vendeur_id = ?`,
      [userId]
    );

    // Ventes par mois (12 derniers mois)
    const [ventesParMois] = await db.execute(
      `SELECT DATE_FORMAT(date_vente,'%Y-%m') AS mois,
              COUNT(*) AS nb_ventes, SUM(prix_total) AS ca
       FROM ventes
       WHERE vendeur_id = ? AND date_vente >= DATE_SUB(NOW(), INTERVAL 12 MONTH)
       GROUP BY DATE_FORMAT(date_vente,'%Y-%m')
       ORDER BY mois ASC`,
      [userId]
    );

    // Top 5 produits vendus par cet utilisateur
    const [topProduits] = await db.execute(
      `SELECT m.nom, SUM(v.quantite) AS qt_vendue, SUM(v.prix_total) AS ca
       FROM ventes v JOIN medicaments m ON v.medicament_id = m.id
       WHERE v.vendeur_id = ?
       GROUP BY v.medicament_id, m.nom
       ORDER BY qt_vendue DESC LIMIT 5`,
      [userId]
    );

    // 20 dernières ventes
    const [dernieresVentes] = await db.execute(
      `SELECT v.id, v.date_vente, v.quantite, v.prix_unitaire, v.prix_total,
              m.nom AS medicament
       FROM ventes v JOIN medicaments m ON v.medicament_id = m.id
       WHERE v.vendeur_id = ?
       ORDER BY v.date_vente DESC LIMIT 20`,
      [userId]
    );

    // Historique de connexion (20 dernières)
    const connexions = await connexionModel.getByUser(userId, 20);
    const nbConnexions = await connexionModel.countByUser(userId);
    const derniereConnexion = await connexionModel.getLastByUser(userId);

    res.json({
      user,
      statsVentes,
      ventesParMois,
      topProduits,
      dernieresVentes,
      connexions,
      nbConnexions,
      derniereConnexion,
    });
  } catch (err) {
    next(err);
  }
};
