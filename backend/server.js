/**
 * server.js — Point d'entrée principal du backend
 */

const express = require('express');
const cors    = require('cors');
const path    = require('path');
require('dotenv').config();

// Initialiser la connexion DB au démarrage
require('./models/db');

const app = express();

// ── Middleware globaux ─────────────────────────────────────
app.use(cors({
  origin: `http://localhost:${process.env.PORT || 3001}`,
  credentials: true,
}));
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// ── Fichiers statiques (frontend) ──────────────────────────
app.use(express.static(path.join(__dirname, '../frontend')));

// ── Routes API ─────────────────────────────────────────────
app.use('/api/auth',         require('./routes/auth'));
app.use('/api/medicaments',  require('./routes/medicaments'));
app.use('/api/ventes',       require('./routes/ventes'));
app.use('/api/users',        require('./routes/users'));
app.use('/api/stats',        require('./routes/stats'));
app.use('/api/backup',       require('./routes/backup'));
app.use('/api/fournisseurs', require('./routes/fournisseurs'));
app.use('/api/commandes',    require('./routes/commandes'));
app.use('/api/rapports',     require('./routes/rapports'));
app.use('/api/emprunts',     require('./routes/emprunts'));

// ── Fallback : servir login.html pour toute autre route ───
app.get('/', (req, res) => {
  res.redirect('/pages/login.html');
});

// ── Gestionnaire d'erreurs global ─────────────────────────
app.use((err, req, res, next) => { // eslint-disable-line no-unused-vars
  console.error('[Erreur]', err.message);
  const status = err.status || 500;
  res.status(status).json({
    error: status === 500 ? 'Erreur interne du serveur' : err.message,
  });
});

// ── Démarrage ─────────────────────────────────────────────
const PORT = process.env.PORT || 3000;
app.listen(PORT, () => {
  console.log(`\n╔══════════════════════════════════════╗`);
  console.log(`║   Pharmacie - Serveur démarré        ║`);
  console.log(`║   http://localhost:${PORT}              ║`);
  console.log(`╚══════════════════════════════════════╝\n`);
});
