const router      = require('express').Router();
const ctrl        = require('../controllers/recouvrementsController');
const verify      = require('../middlewares/auth');
const requireRole = require('../middlewares/role');
const validate    = require('../middlewares/validate');
const { recouvrementCreateSchema } = require('../validators/schemas');

router.get('/',    verify, requireRole('ADMIN'), ctrl.getAll);
router.get('/:id', verify, requireRole('ADMIN'), ctrl.getOne);
router.post('/',   verify, requireRole('ADMIN'), validate(recouvrementCreateSchema), ctrl.create);

module.exports = router;
