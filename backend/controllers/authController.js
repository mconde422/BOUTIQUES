/**
 * authController.js — Authentification
 */

const bcrypt = require('bcryptjs');
const { validationResult } = require('express-validator');
const authService     = require('../services/authService');
const userModel       = require('../models/userModel');
const connexionModel  = require('../models/connexionModel');

exports.login = async (req, res, next) => {
  try {
    const { username, password } = req.body;
    const user = await authService.login({ username, password });

    // Régénérer la session à chaque connexion (empêche la fixation de session)
    req.session.regenerate((err) => {
      if (err) return next(err);

      req.session.userId   = user.id;
      req.session.username = user.username;
      req.session.role     = user.role;

      // Enregistrer la connexion (non-bloquant)
      connexionModel.log({
        user_id:    user.id,
        ip_address: req.ip || req.connection?.remoteAddress,
        user_agent: req.headers['user-agent'],
      }).catch(() => {});

      req.session.save((saveErr) => {
        if (saveErr) return next(saveErr);
        res.json({ user });
      });
    });
  } catch (err) {
    if (err.code === 'INVALID') return res.status(401).json({ error: err.message });
    next(err);
  }
};

exports.logout = (req, res, next) => {
  req.session.destroy((err) => {
    if (err) return next(err);
    res.clearCookie('boutique.sid');
    res.json({ message: 'Déconnecté.' });
  });
};

exports.me = async (req, res, next) => {
  try {
    const user = await userModel.findById(req.user.id);
    if (!user) return res.status(404).json({ error: 'Utilisateur introuvable.' });
    res.json(user);
  } catch (err) {
    next(err);
  }
};

exports.changePassword = async (req, res, next) => {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({ error: errors.array()[0].msg });
    }

    const { ancienPassword, nouveauPassword } = req.body;

    const user = await userModel.findByUsername(req.user.username);
    const match = await bcrypt.compare(ancienPassword, user.password);
    if (!match) {
      return res.status(401).json({ error: 'Ancien mot de passe incorrect.' });
    }

    const hash = await bcrypt.hash(nouveauPassword, 12);
    await userModel.update(req.user.id, {
      username: user.username,
      role: user.role,
      password: hash,
    });

    res.json({ message: 'Mot de passe modifié avec succès.' });
  } catch (err) {
    next(err);
  }
};
