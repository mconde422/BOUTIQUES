const router      = require('express').Router();
const ctrl        = require('../controllers/empruntsController');
const verify      = require('../middlewares/auth');
const requireRole = require('../middlewares/role');
const validate    = require('../middlewares/validate');
const { empruntCreateSchema, empruntUpdateSchema } = require('../validators/schemas');

// Tous les authentifiés
router.get('/',       verify, ctrl.getAll);
router.get('/stats',  verify, ctrl.getStats);
router.get('/:id',    verify, ctrl.getOne);
router.post('/',      verify, validate(empruntCreateSchema), ctrl.create);
router.put('/:id',    verify, validate(empruntUpdateSchema), ctrl.update);
router.put('/:id/rembourser', verify, ctrl.rembourser);

// Admin seulement
router.put('/:id/valider', verify, requireRole('ADMIN'), ctrl.valider);
router.put('/:id/refuser', verify, requireRole('ADMIN'), ctrl.refuser);
router.put('/:id/annuler', verify, requireRole('ADMIN'), ctrl.annuler);

module.exports = router;
