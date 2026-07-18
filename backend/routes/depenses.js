const router      = require('express').Router();
const ctrl        = require('../controllers/depenseController');
const verify      = require('../middlewares/auth');
const requireRole = require('../middlewares/role');
const validate     = require('../middlewares/validate');
const { depenseCreateSchema, depenseUpdateSchema } = require('../validators/schemas');

// Donnée financière sensible : tout réservé ADMIN (y compris la lecture)
router.get('/',       verify, requireRole('ADMIN'), ctrl.getAll);
router.post('/',      verify, requireRole('ADMIN'), validate(depenseCreateSchema), ctrl.create);
router.put('/:id',    verify, requireRole('ADMIN'), validate(depenseUpdateSchema), ctrl.update);
router.delete('/:id', verify, requireRole('ADMIN'), ctrl.remove);

module.exports = router;
