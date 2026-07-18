/**
 * authService.js — Vérification des identifiants de connexion
 */

const bcrypt    = require('bcryptjs');
const userModel = require('../models/userModel');

exports.login = async ({ username, password }) => {
  const user = await userModel.findByUsername(username);
  // Message générique pour éviter l'énumération d'utilisateurs
  if (!user) {
    const err = new Error('Identifiants incorrects.');
    err.code = 'INVALID';
    throw err;
  }

  const match = await bcrypt.compare(password, user.password);
  if (!match) {
    const err = new Error('Identifiants incorrects.');
    err.code = 'INVALID';
    throw err;
  }

  return { id: user.id, username: user.username, role: user.role };
};
