/**
 * authController.js — Authentification
 */

const bcrypt = require('bcryptjs');
const jwt    = require('jsonwebtoken');
const { validationResult } = require('express-validator');
const userModel      = require('../models/userModel');
const connexionModel = require('../models/connexionModel');

exports.login = async (req, res, next) => {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({ error: errors.array()[0].msg });
    }

    const { username, password } = req.body;

    const user = await userModel.findByUsername(username);
    // Message générique pour éviter l'énumération d'utilisateurs
    if (!user) {
      return res.status(401).json({ error: 'Identifiants incorrects.' });
    }

    const match = await bcrypt.compare(password, user.password);
    if (!match) {
      return res.status(401).json({ error: 'Identifiants incorrects.' });
    }

    const token = jwt.sign(
      { id: user.id, username: user.username, role: user.role },
      process.env.JWT_SECRET,
      { expiresIn: process.env.JWT_EXPIRES_IN || '8h' }
    );

    // Enregistrer la connexion (non-bloquant)
    connexionModel.log({
      user_id:    user.id,
      ip_address: req.ip || req.connection?.remoteAddress,
      user_agent: req.headers['user-agent'],
    }).catch(() => {}); // silencieux si table absente (avant migration)

    res.json({
      token,
      user: { id: user.id, username: user.username, role: user.role },
    });
  } catch (err) {
    next(err);
  }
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

    const hash = await bcrypt.hash(nouveauPassword, 10);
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
