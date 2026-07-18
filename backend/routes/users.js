const router      = require('express').Router();
const ctrl        = require('../controllers/usersController');
const verify      = require('../middlewares/auth');
const requireRole = require('../middlewares/role');
const validate     = require('../middlewares/validate');
const { userCreateSchema, userUpdateSchema } = require('../validators/schemas');

router.get('/',          verify, requireRole('ADMIN'), ctrl.getAll);
router.get('/:id/stats', verify, requireRole('ADMIN'), ctrl.getStats); // profil complet
router.get('/:id',       verify, requireRole('ADMIN'), ctrl.getOne);
router.post('/',    verify, requireRole('ADMIN'), validate(userCreateSchema), ctrl.create);
router.put('/:id',  verify, requireRole('ADMIN'), validate(userUpdateSchema), ctrl.update);
router.delete('/:id', verify, requireRole('ADMIN'), ctrl.remove);

module.exports = router;
