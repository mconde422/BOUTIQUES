/**
 * session.js — Configuration des sessions serveur (remplace le JWT)
 */

const session    = require('express-session');
const MySQLStore = require('express-mysql-session')(session);

const store = new MySQLStore({
  host:     process.env.DB_HOST     || 'localhost',
  port:     parseInt(process.env.DB_PORT) || 3306,
  user:     process.env.DB_USER     || 'root',
  password: process.env.DB_PASSWORD || '',
  database: process.env.DB_NAME     || 'boutique',
  clearExpired: true,
  checkExpirationInterval: 15 * 60 * 1000, // purge des sessions expirées toutes les 15 min
  expiration: 8 * 60 * 60 * 1000,          // aligné sur cookie.maxAge
  createDatabaseTable: false, // la table `sessions` est créée par database/schema.sql
});

store.on('error', (err) => {
  console.error('[session-store]', err.message);
});

module.exports = session({
  store,
  secret: process.env.SESSION_SECRET,
  name: 'boutique.sid',
  resave: false,
  saveUninitialized: false,
  cookie: {
    httpOnly: true,
    sameSite: 'strict',
    secure: false, // pas de HTTPS en local ; à passer à true derrière un reverse-proxy TLS
    maxAge: 8 * 60 * 60 * 1000, // 8h, aligné sur l'ancienne durée de session JWT
  },
});
