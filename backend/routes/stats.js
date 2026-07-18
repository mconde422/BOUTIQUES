const router      = require('express').Router();
const ctrl        = require('../controllers/statsController');
const verify      = require('../middlewares/auth');
const requireRole = require('../middlewares/role');

router.get('/dashboard',     verify, requireRole('ADMIN'), ctrl.getDashboard);
router.get('/sales-series',  verify, requireRole('ADMIN'), ctrl.getSalesSeries);

module.exports = router;
