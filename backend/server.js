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
app.use(require('./config/session'));

// ── Manifest PWA dynamique (avant express.static pour l'intercepter) ──
app.get('/manifest.json', require('./controllers/configController').getManifest);

// ── Fichiers statiques (frontend) ──────────────────────────
app.use(express.static(path.join(__dirname, '../frontend')));

// ── Routes API ─────────────────────────────────────────────
app.use('/api/auth',         require('./routes/auth'));
app.use('/api/categories',   require('./routes/categoryRoutes'));
app.use('/api/produits',     require('./routes/produits'));
app.use('/api/ventes',       require('./routes/ventes'));
app.use('/api/users',        require('./routes/users'));
app.use('/api/stats',        require('./routes/stats'));
app.use('/api/backup',       require('./routes/backup'));
app.use('/api/fournisseurs', require('./routes/fournisseurs'));
app.use('/api/magasins',     require('./routes/magasins'));
app.use('/api/ravitaillements', require('./routes/ravitaillements'));
app.use('/api/demandes-ravitaillement', require('./routes/demandesRavitaillement'));
app.use('/api/controles', require('./routes/controles'));
app.use('/api/retours-magasin', require('./routes/retoursMagasin'));
app.use('/api/recouvrements', require('./routes/recouvrements'));
app.use('/api/commandes',    require('./routes/commandes'));
app.use('/api/rapports',     require('./routes/rapports'));
app.use('/api/emprunts',     require('./routes/emprunts'));
app.use('/api/retours',      require('./routes/retours'));
app.use('/api/depenses',            require('./routes/depenses'));
app.use('/api/categories-depenses', require('./routes/categoriesDepenses'));
app.use('/api/recettes',     require('./routes/recettes'));
app.use('/api/config',       require('./routes/config'));

// ── Fallback : servir login.html pour toute autre route ───
app.get('/', (req, res) => {
  res.redirect('/pages/login.html');
});

// ── Gestionnaire d'erreurs global ─────────────────────────
app.use((err, req, res, next) => {
  console.error('[Erreur]', err.message);
  // Une erreur peut survenir après l'envoi de la réponse (ex: écriture async de session
  // par session-file-store) — retransmettre à Express plutôt que d'écrire des en-têtes
  // déjà envoyés, ce qui crasherait le process (voir doc Express sur les error handlers).
  if (res.headersSent) {
    return next(err);
  }
  const status = err.status || 500;
  res.status(status).json({
    error: status === 500 ? 'Erreur interne du serveur' : err.message,
  });
});

// ── Démarrage ─────────────────────────────────────────────
const PORT = process.env.PORT || 3000;
app.listen(PORT, () => {
  console.log(`\n╔══════════════════════════════════════╗`);
  console.log(`║   Boutique - Serveur démarré         ║`);
  console.log(`║   http://localhost:${PORT}              ║`);
  console.log(`╚══════════════════════════════════════╝\n`);
});
