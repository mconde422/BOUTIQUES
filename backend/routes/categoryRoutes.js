const router      = require('express').Router();
const ctrl        = require('../controllers/categoryController');
const verify      = require('../middlewares/auth');
const requireRole = require('../middlewares/role');
const validate     = require('../middlewares/validate');
const { categoryCreateSchema, categoryUpdateSchema } = require('../validators/schemas');

// Lecture : tous les utilisateurs connectés (filtre caisse/stock)
router.get('/', verify, ctrl.getAll);

// Écriture : ADMIN uniquement
router.post('/',      verify, requireRole('ADMIN'), validate(categoryCreateSchema), ctrl.create);
router.put('/:id',    verify, requireRole('ADMIN'), validate(categoryUpdateSchema), ctrl.update);
router.delete('/:id', verify, requireRole('ADMIN'), ctrl.remove);

module.exports = router;
