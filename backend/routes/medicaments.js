const router      = require('express').Router();
const ctrl        = require('../controllers/medicamentsController');
const verify      = require('../middlewares/auth');
const requireRole = require('../middlewares/role');
const { body }    = require('express-validator');

const validateMed = [
  body('nom').trim().notEmpty().withMessage('Le nom est requis.')
             .isLength({ max: 150 }).withMessage('Nom trop long (max 150 caractères).'),
  body('prix').isFloat({ gt: 0 }).withMessage('Le prix doit être un nombre positif.'),
  body('stock').isInt({ min: 0 }).withMessage('Le stock doit être un entier positif ou zéro.'),
  body('stock_minimum').optional().isInt({ min: 0 }).withMessage('Le stock minimum doit être >= 0.'),
  body('date_expiration').optional({ nullable: true, checkFalsy: true })
    .isDate().withMessage('Date d\'expiration invalide (format YYYY-MM-DD).'),
];

router.get('/categories',    verify,               ctrl.getCategories);
router.get('/',              verify,               ctrl.getAll);
router.get('/:id/detail',    verify,               ctrl.getDetail);   // fiche complète
router.get('/:id',           verify,               ctrl.getOne);
router.post('/',             verify, requireRole('ADMIN'), validateMed, ctrl.create);
router.put('/:id',           verify, requireRole('ADMIN'), validateMed, ctrl.update);
router.delete('/:id',        verify, requireRole('ADMIN'), ctrl.softDelete);

module.exports = router;
