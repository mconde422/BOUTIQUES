const router      = require('express').Router();
const ctrl        = require('../controllers/commandesController');
const verify      = require('../middlewares/auth');
const requireRole = require('../middlewares/role');
const { body }    = require('express-validator');

const validate = [
  body('fournisseur_id').isInt({ gt: 0 }).withMessage('Fournisseur requis.'),
  body('details').isArray({ min: 1 }).withMessage('Au moins un article requis.'),
];

// 'RECUE' est volontairement exclu : ce statut ne peut être atteint que via
// POST /:id/recevoir, qui incrémente le stock et met à jour prix_achat dans
// une transaction verrouillée. Le permettre ici désynchroniserait stock et
// statut silencieusement.
const validateUpdateStatut = [
  body('statut').optional().isIn(['EN_ATTENTE', 'PARTIELLE', 'ANNULEE'])
    .withMessage("Statut invalide. Utilisez POST /:id/recevoir pour marquer une commande comme reçue."),
  body('statut_paiement').optional().isIn(['NON_PAYE', 'PARTIEL', 'PAYE'])
    .withMessage('Statut de paiement invalide.'),
  body('montant_paye').optional().isFloat({ min: 0 }).withMessage('Montant payé invalide.'),
  body('date_livraison_reelle').optional().isISO8601().withMessage('Date de livraison invalide.'),
  body('notes').optional({ nullable: true }).isString().trim().isLength({ max: 2000 }).withMessage('Notes trop longues.'),
];

router.get('/stats-dues',    verify, requireRole('ADMIN'), ctrl.getStatsDues);
router.get('/',              verify, requireRole('ADMIN'), ctrl.getAll);
router.get('/:id',           verify, requireRole('ADMIN'), ctrl.getOne);
router.post('/',             verify, requireRole('ADMIN'), validate, ctrl.create);
router.post('/:id/recevoir', verify, requireRole('ADMIN'), ctrl.recevoir);
router.patch('/:id',         verify, requireRole('ADMIN'), validateUpdateStatut, ctrl.updateStatut);

module.exports = router;
