const router      = require('express').Router();
const ctrl        = require('../controllers/recetteController');
const verify      = require('../middlewares/auth');
const requireRole = require('../middlewares/role');

router.get('/', verify, requireRole('ADMIN'), ctrl.getRapport);

module.exports = router;
