const router      = require('express').Router();
const ctrl        = require('../controllers/ventesController');
const verify      = require('../middlewares/auth');
const requireRole = require('../middlewares/role');
const { body }    = require('express-validator');

const validateVente = [
  body('medicament_id').isInt({ gt: 0 }).withMessage('Médicament invalide.'),
  body('quantite').isInt({ gt: 0 }).withMessage('La quantité doit être un entier positif.'),
];

// Tous les utilisateurs authentifiés peuvent créer une vente
router.post('/batch', verify, ctrl.createBatch);
router.post('/', verify, validateVente, ctrl.create);

// Seul l'admin peut voir toutes les ventes
router.get('/',    verify, requireRole('ADMIN'), ctrl.getAll);
router.get('/:id', verify, requireRole('ADMIN'), ctrl.getOne);

module.exports = router;
