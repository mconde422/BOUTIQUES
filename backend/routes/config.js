const router      = require('express').Router();
const ctrl        = require('../controllers/configController');
const verify      = require('../middlewares/auth');
const requireRole = require('../middlewares/role');

// Public : nécessaire pour appliquer le branding sur login.html avant authentification
router.get('/', ctrl.get);
router.put('/', verify, requireRole('ADMIN'), ctrl.update);

module.exports = router;
