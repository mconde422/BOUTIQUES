const router      = require('express').Router();
const ctrl        = require('../controllers/produitsController');
const verify      = require('../middlewares/auth');
const requireRole = require('../middlewares/role');
const validate     = require('../middlewares/validate');
const { stockMovementSchema } = require('../validators/schemas');
const { body }    = require('express-validator');

const validateProduit = [
  body('nom').trim().notEmpty().withMessage('Le nom est requis.')
             .isLength({ max: 150 }).withMessage('Nom trop long (max 150 caractères).'),
  body('categorie_id').isInt({ gt: 0 }).withMessage('La catégorie est requise.'),
  body('prix_vente_gros').isFloat({ gt: 0 }).withMessage('Le prix de vente en gros doit être un nombre positif.'),
  body('prix_vente_detail').isFloat({ gt: 0 }).withMessage('Le prix de vente au détail doit être un nombre positif.'),
  // Optionnel : un produit non inventorié créé pendant un recouvrement (coût inconnu)
  // doit pouvoir être créé sans prix d'achat — son coût est alors traité comme nul
  // (bénéfice = montant recouvré intégral, voir recouvrementModel.getCaBeneficeByMagasin).
  body('prix_achat').optional({ nullable: true, checkFalsy: true })
    .isFloat({ gt: 0 }).withMessage('Le prix d\'achat doit être un nombre positif s\'il est renseigné.'),
  body('unites_par_gros').optional({ nullable: true, checkFalsy: true })
    .isInt({ min: 1 }).withMessage('Le nombre d\'unités détail par gros doit être un entier positif (1 = pas de carton).'),
  body('stock_gros').optional({ nullable: true, checkFalsy: true })
    .isInt({ min: 0 }).withMessage('Le stock gros doit être un entier positif ou zéro.'),
  body('stock_minimum').optional().isInt({ min: 0 }).withMessage('Le stock minimum doit être >= 0.'),
  body('date_expiration').optional({ nullable: true, checkFalsy: true })
    .isDate().withMessage('Date d\'expiration invalide (format YYYY-MM-DD).'),
  body('duree_garantie_jours').optional({ nullable: true, checkFalsy: true })
    .isInt({ min: 0 }).withMessage('La durée de garantie doit être un entier positif ou zéro.'),
];

router.get('/',                 verify,               ctrl.getAll);
router.get('/:id/stock-detail', verify,               ctrl.getStockDetail); // fiche complète
router.post('/:id/mouvements',  verify, requireRole('ADMIN'), validate(stockMovementSchema), ctrl.addMouvement);
router.get('/:id',              verify,               ctrl.getOne);
router.post('/',                verify, requireRole('ADMIN'), validateProduit, ctrl.create);
router.put('/:id',              verify, requireRole('ADMIN'), validateProduit, ctrl.update);
router.delete('/:id',           verify, requireRole('ADMIN'), ctrl.softDelete);

module.exports = router;
