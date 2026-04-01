const router      = require('express').Router();
const ctrl        = require('../controllers/commandesController');
const verify      = require('../middlewares/auth');
const requireRole = require('../middlewares/role');
const { body }    = require('express-validator');

const validate = [
  body('fournisseur_id').isInt({ gt: 0 }).withMessage('Fournisseur requis.'),
  body('details').isArray({ min: 1 }).withMessage('Au moins un article requis.'),
];

router.get('/stats-dues', verify, requireRole('ADMIN'), ctrl.getStatsDues);
router.get('/',           verify, requireRole('ADMIN'), ctrl.getAll);
router.get('/:id',        verify, requireRole('ADMIN'), ctrl.getOne);
router.post('/',          verify, requireRole('ADMIN'), validate, ctrl.create);
router.patch('/:id',      verify, requireRole('ADMIN'), ctrl.updateStatut);

module.exports = router;
