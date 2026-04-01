const router      = require('express').Router();
const ctrl        = require('../controllers/empruntsController');
const verify      = require('../middlewares/auth');
const requireRole = require('../middlewares/role');

// Tous les authentifiés
router.get('/',       verify, ctrl.getAll);
router.get('/stats',  verify, ctrl.getStats);
router.get('/:id',    verify, ctrl.getOne);
router.post('/',      verify, ctrl.create);
router.put('/:id',           verify, ctrl.update);
router.put('/:id/encaisser', verify, ctrl.encaisser);

// Admin seulement
router.put('/:id/valider',  verify, requireRole('ADMIN'), ctrl.valider);
router.put('/:id/refuser',  verify, requireRole('ADMIN'), ctrl.refuser);
router.put('/:id/annuler',  verify, requireRole('ADMIN'), ctrl.annuler);

module.exports = router;
