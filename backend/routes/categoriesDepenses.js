const router      = require('express').Router();
const ctrl        = require('../controllers/categorieDepenseController');
const verify      = require('../middlewares/auth');
const requireRole = require('../middlewares/role');
const validate     = require('../middlewares/validate');
const { categoryCreateSchema, categoryUpdateSchema } = require('../validators/schemas');

router.get('/',       verify, requireRole('ADMIN'), ctrl.getAll);
router.post('/',      verify, requireRole('ADMIN'), validate(categoryCreateSchema), ctrl.create);
router.put('/:id',    verify, requireRole('ADMIN'), validate(categoryUpdateSchema), ctrl.update);
router.delete('/:id', verify, requireRole('ADMIN'), ctrl.remove);

module.exports = router;
