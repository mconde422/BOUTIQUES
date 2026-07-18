const router      = require('express').Router();
const ctrl        = require('../controllers/backupController');
const verify      = require('../middlewares/auth');
const requireRole = require('../middlewares/role');
const multer      = require('multer');
const path        = require('path');

const storage = multer.diskStorage({
  destination: path.join(__dirname, '../uploads'),
  filename: (req, file, cb) => {
    cb(null, `restore_${Date.now()}.sql`);
  },
});

const upload = multer({
  storage,
  limits: { fileSize: 80 * 1024 * 1024 }, // 80 MB max
  fileFilter: (req, file, cb) => {
    if (file.originalname.endsWith('.sql') || file.mimetype === 'application/octet-stream'
        || file.mimetype === 'text/plain') {
      cb(null, true);
    } else {
      // multer 2.x : passer false pour rejeter sans erreur fatale
      cb(null, false);
    }
  },
});

router.get('/download', verify, requireRole('ADMIN'), ctrl.download);
router.post('/restore', verify, requireRole('ADMIN'), upload.single('sqlFile'), ctrl.restore);

module.exports = router;
