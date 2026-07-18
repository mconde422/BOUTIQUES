const router      = require('express').Router();
const ctrl        = require('../controllers/controlesController');
const verify      = require('../middlewares/auth');
const requireRole = require('../middlewares/role');
const validate    = require('../middlewares/validate');
const { controleCreateSchema } = require('../validators/schemas');

// Immuable par conception : aucune route PUT/DELETE (voir controlePhysiqueService).
router.get('/',    verify, requireRole('ADMIN'), ctrl.getAll);
router.get('/:id', verify, requireRole('ADMIN'), ctrl.getOne);
router.post('/',   verify, requireRole('ADMIN'), validate(controleCreateSchema), ctrl.create);

module.exports = router;
