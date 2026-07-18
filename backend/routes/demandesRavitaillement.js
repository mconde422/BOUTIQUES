const router      = require('express').Router();
const ctrl        = require('../controllers/demandesRavitaillementController');
const verify      = require('../middlewares/auth');
const requireRole = require('../middlewares/role');
const validate    = require('../middlewares/validate');
const { demandeRavitaillementCreateSchema, demandeRavitaillementUpdateSchema } = require('../validators/schemas');

router.get('/',    verify, requireRole('ADMIN'), ctrl.getAll);
router.get('/:id', verify, requireRole('ADMIN'), ctrl.getOne);

router.post('/',            verify, requireRole('ADMIN'), validate(demandeRavitaillementCreateSchema), ctrl.create);
router.put('/:id',          verify, requireRole('ADMIN'), validate(demandeRavitaillementUpdateSchema), ctrl.update);
router.post('/:id/refuser', verify, requireRole('ADMIN'), ctrl.refuser);
router.post('/:id/annuler', verify, requireRole('ADMIN'), ctrl.annuler);

module.exports = router;
