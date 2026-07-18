const router   = require('express').Router();
const ctrl     = require('../controllers/retourController');
const verify   = require('../middlewares/auth');
const validate = require('../middlewares/validate');
const { retourCreateSchema } = require('../validators/schemas');

// EMPLOYE et ADMIN peuvent créer un retour ; la liste est filtrée par utilisateur pour un non-admin
router.get('/',  verify, ctrl.getAll);
router.post('/', verify, validate(retourCreateSchema), ctrl.create);

module.exports = router;
