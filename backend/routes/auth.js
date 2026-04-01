const router  = require('express').Router();
const ctrl    = require('../controllers/authController');
const verify  = require('../middlewares/auth');
const { body } = require('express-validator');

const loginValidation = [
  body('username').trim().notEmpty().withMessage('Nom d\'utilisateur requis.'),
  body('password').notEmpty().withMessage('Mot de passe requis.'),
];

const changePassValidation = [
  body('ancienPassword').notEmpty().withMessage('Ancien mot de passe requis.'),
  body('nouveauPassword').isLength({ min: 6 }).withMessage('Le nouveau mot de passe doit contenir au moins 6 caractères.'),
];

router.post('/login',           loginValidation,      ctrl.login);
router.get('/me',               verify,               ctrl.me);
router.put('/change-password',  verify, changePassValidation, ctrl.changePassword);

module.exports = router;
