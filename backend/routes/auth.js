const router  = require('express').Router();
const ctrl    = require('../controllers/authController');
const verify  = require('../middlewares/auth');
const validate = require('../middlewares/validate');
const { loginLimiter } = require('../middlewares/rateLimit');
const { loginSchema } = require('../validators/schemas');
const { body } = require('express-validator');

const changePassValidation = [
  body('ancienPassword').notEmpty().withMessage('Ancien mot de passe requis.'),
  body('nouveauPassword').isLength({ min: 6 }).withMessage('Le nouveau mot de passe doit contenir au moins 6 caractères.'),
];

router.post('/login',           loginLimiter, validate(loginSchema), ctrl.login);
router.post('/logout',          verify,       ctrl.logout);
router.get('/me',               verify,       ctrl.me);
router.put('/change-password',  verify, changePassValidation, ctrl.changePassword);

module.exports = router;
