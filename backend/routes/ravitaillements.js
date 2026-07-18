const router      = require('express').Router();
const ctrl        = require('../controllers/ravitaillementsController');
const verify      = require('../middlewares/auth');
const requireRole = require('../middlewares/role');
const validate    = require('../middlewares/validate');
const { ravitaillementCreateSchema, ravitaillementAnnulerSchema } = require('../validators/schemas');

// Opération financière/stock sensible : réservée à l'admin, y compris la lecture.
router.get('/',    verify, requireRole('ADMIN'), ctrl.getAll);
router.get('/:id', verify, requireRole('ADMIN'), ctrl.getOne);

router.post('/',           verify, requireRole('ADMIN'), validate(ravitaillementCreateSchema), ctrl.create);
router.post('/:id/annuler', verify, requireRole('ADMIN'), validate(ravitaillementAnnulerSchema), ctrl.annuler);

module.exports = router;
