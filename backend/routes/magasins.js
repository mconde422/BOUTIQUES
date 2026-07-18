const router      = require('express').Router();
const ctrl        = require('../controllers/magasinsController');
const verify      = require('../middlewares/auth');
const requireRole = require('../middlewares/role');
const validate    = require('../middlewares/validate');
const { magasinCreateSchema, magasinUpdateSchema } = require('../validators/schemas');

// Tous les authentifiés peuvent consulter
router.get('/',           verify, ctrl.getAll);
router.get('/:id',        verify, ctrl.getOne);
router.get('/:id/stock',  verify, requireRole('ADMIN'), ctrl.getStock);
router.get('/:id/responsables-historique', verify, requireRole('ADMIN'), ctrl.getResponsableHistorique);

// CRUD réservé ADMIN
router.post('/',      verify, requireRole('ADMIN'), validate(magasinCreateSchema), ctrl.create);
router.put('/:id',    verify, requireRole('ADMIN'), validate(magasinUpdateSchema), ctrl.update);
router.delete('/:id', verify, requireRole('ADMIN'), ctrl.remove);

module.exports = router;
