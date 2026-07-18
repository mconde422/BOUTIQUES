const router = require('express').Router();
const ctrl   = require('../controllers/ventesController');
const verify = require('../middlewares/auth');

// Tous les utilisateurs authentifiés peuvent créer une vente
router.post('/batch', verify, ctrl.createBatch);

// EMPLOYE : ne voit que ses propres transactions (filtré côté contrôleur) — ADMIN voit tout
router.get('/transactions',     verify, ctrl.getTransactions);
router.get('/transactions/:id', verify, ctrl.getTransaction);

module.exports = router;
