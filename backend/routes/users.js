const router      = require('express').Router();
const ctrl        = require('../controllers/usersController');
const verify      = require('../middlewares/auth');
const requireRole = require('../middlewares/role');
const { body }    = require('express-validator');

const validateUser = [
  body('username').trim().notEmpty().withMessage('Nom d\'utilisateur requis.')
                  .isLength({ min: 3, max: 50 }).withMessage('Nom d\'utilisateur : 3 à 50 caractères.')
                  .matches(/^[a-zA-Z0-9_]+$/).withMessage('Nom d\'utilisateur : lettres, chiffres et _ uniquement.'),
  body('role').isIn(['ADMIN', 'EMPLOYE']).withMessage('Rôle invalide.'),
];

const validateCreate = [
  ...validateUser,
  body('password').isLength({ min: 6 }).withMessage('Mot de passe : minimum 6 caractères.'),
];

const validateUpdate = [
  ...validateUser,
  body('password').optional({ checkFalsy: true })
    .isLength({ min: 6 }).withMessage('Mot de passe : minimum 6 caractères.'),
];

router.get('/',          verify, requireRole('ADMIN'), ctrl.getAll);
router.get('/:id/stats', verify, requireRole('ADMIN'), ctrl.getStats); // profil complet
router.get('/:id',       verify, requireRole('ADMIN'), ctrl.getOne);
router.post('/',    verify, requireRole('ADMIN'), validateCreate, ctrl.create);
router.put('/:id',  verify, requireRole('ADMIN'), validateUpdate, ctrl.update);
router.delete('/:id', verify, requireRole('ADMIN'), ctrl.remove);

module.exports = router;
