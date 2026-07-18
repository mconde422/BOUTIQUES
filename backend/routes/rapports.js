const router      = require('express').Router();
const ctrl        = require('../controllers/rapportsController');
const verify      = require('../middlewares/auth');
const requireRole = require('../middlewares/role');

router.get('/ventes',       verify, requireRole('ADMIN'), ctrl.rapportVentes);
router.get('/produits',     verify, requireRole('ADMIN'), ctrl.rapportProduits);
router.get('/stock',        verify, requireRole('ADMIN'), ctrl.rapportStock);
router.get('/expirations',  verify, requireRole('ADMIN'), ctrl.rapportExpirations);
router.get('/financier',    verify, requireRole('ADMIN'), ctrl.rapportFinancier);
router.get('/fournisseurs', verify, requireRole('ADMIN'), ctrl.rapportFournisseurs);
router.get('/vendeurs',     verify, requireRole('ADMIN'), ctrl.rapportVendeurs);
router.get('/situation-magasins', verify, requireRole('ADMIN'), ctrl.rapportSituationMagasins);

module.exports = router;
