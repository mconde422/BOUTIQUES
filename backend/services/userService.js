/**
 * userService.js — Gestion des comptes utilisateurs
 */

const bcrypt         = require('bcryptjs');
const userModel      = require('../models/userModel');
const connexionModel = require('../models/connexionModel');
const db             = require('../models/db');

const BCRYPT_ROUNDS = 12;

exports.getAll  = () => userModel.getAll();
exports.getById = (id) => userModel.findById(id);

exports.create = async ({ username, password, role }) => {
  const existing = await userModel.findByUsername(username);
  if (existing) {
    const err = new Error("Ce nom d'utilisateur est déjà pris.");
    err.code = 'CONFLICT';
    throw err;
  }
  const hash = await bcrypt.hash(password, BCRYPT_ROUNDS);
  return userModel.create({ username, password: hash, role });
};

exports.update = async (id, { username, role, password }) => {
  // Empêcher de rétrograder le dernier admin
  if (role !== 'ADMIN') {
    const target = await userModel.findById(id);
    if (target && target.role === 'ADMIN') {
      const nbAdmins = await userModel.countAdmins();
      if (nbAdmins <= 1) {
        const err = new Error('Impossible de rétrograder le dernier administrateur.');
        err.code = 'INVALID';
        throw err;
      }
    }
  }

  const updateData = { username, role };
  if (password) {
    updateData.password = await bcrypt.hash(password, BCRYPT_ROUNDS);
  }
  return userModel.update(id, updateData);
};

exports.remove = async (id, currentUserId) => {
  if (id === currentUserId) {
    const err = new Error('Vous ne pouvez pas supprimer votre propre compte.');
    err.code = 'FORBIDDEN';
    throw err;
  }

  const target = await userModel.findById(id);
  if (target && target.role === 'ADMIN') {
    const nbAdmins = await userModel.countAdmins();
    if (nbAdmins <= 1) {
      const err = new Error('Impossible de supprimer le dernier administrateur.');
      err.code = 'INVALID';
      throw err;
    }
  }

  return userModel.remove(id); // peut lever CONFLICT (référencé par ventes/emprunts/...)
};

// ── Profil complet d'un utilisateur (ventes rattachées via transactions) ──
exports.getStats = async (userId) => {
  const user = await userModel.findById(userId);
  if (!user) return null;

  const [[statsVentes]] = await db.execute(
    `SELECT COUNT(DISTINCT t.id)           AS nb_ventes,
            COALESCE(SUM(v.prix_total), 0) AS chiffre_affaires,
            COALESCE(SUM(v.quantite),   0) AS unites_vendues,
            COALESCE(SUM(v.prix_total) / NULLIF(COUNT(DISTINCT t.id), 0), 0) AS panier_moyen,
            MIN(t.created_at)              AS premiere_vente,
            MAX(t.created_at)              AS derniere_vente
     FROM ventes v JOIN transactions t ON v.transaction_id = t.id
     WHERE t.vendeur_id = ?`,
    [userId]
  );

  const [ventesParMois] = await db.execute(
    `SELECT DATE_FORMAT(t.created_at,'%Y-%m') AS mois,
            COUNT(DISTINCT t.id) AS nb_ventes, SUM(v.prix_total) AS ca
     FROM ventes v JOIN transactions t ON v.transaction_id = t.id
     WHERE t.vendeur_id = ? AND t.created_at >= DATE_SUB(NOW(), INTERVAL 12 MONTH)
     GROUP BY DATE_FORMAT(t.created_at,'%Y-%m')
     ORDER BY mois ASC`,
    [userId]
  );

  const [topProduits] = await db.execute(
    `SELECT p.nom, SUM(v.quantite) AS qt_vendue, SUM(v.prix_total) AS ca
     FROM ventes v
     JOIN transactions t ON v.transaction_id = t.id
     JOIN produits p ON v.produit_id = p.id
     WHERE t.vendeur_id = ?
     GROUP BY v.produit_id, p.nom
     ORDER BY qt_vendue DESC LIMIT 5`,
    [userId]
  );

  const [dernieresVentes] = await db.execute(
    `SELECT v.id, t.created_at AS date_vente, v.quantite, v.prix_unitaire, v.prix_total,
            p.nom AS produit
     FROM ventes v
     JOIN transactions t ON v.transaction_id = t.id
     JOIN produits p ON v.produit_id = p.id
     WHERE t.vendeur_id = ?
     ORDER BY t.created_at DESC LIMIT 20`,
    [userId]
  );

  const connexions        = await connexionModel.getByUser(userId, 20);
  const nbConnexions       = await connexionModel.countByUser(userId);
  const derniereConnexion  = await connexionModel.getLastByUser(userId);

  return {
    user, statsVentes, ventesParMois, topProduits, dernieresVentes,
    connexions, nbConnexions, derniereConnexion,
  };
};
