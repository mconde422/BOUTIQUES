const router      = require('express').Router();
const ctrl        = require('../controllers/fournisseursController');
const verify      = require('../middlewares/auth');
const requireRole = require('../middlewares/role');
const { body }    = require('express-validator');

const validate = [
  body('nom').trim().notEmpty().withMessage('Nom requis.').isLength({ max: 150 }),
  body('email').optional({ checkFalsy: true }).isEmail().withMessage('Email invalide.'),
];

// Tous les authentifiés peuvent consulter
router.get('/',     verify, ctrl.getAll);
router.get('/:id',  verify, ctrl.getOne);

// CRUD réservé ADMIN
router.post('/',    verify, requireRole('ADMIN'), validate, ctrl.create);
router.put('/:id',  verify, requireRole('ADMIN'), validate, ctrl.update);
router.delete('/:id', verify, requireRole('ADMIN'), ctrl.remove);

module.exports = router;
