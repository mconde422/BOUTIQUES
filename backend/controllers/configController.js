/**
 * configController.js — Configuration dynamique de la boutique
 */

const configService = require('../services/configService');

exports.get = async (req, res, next) => {
  try {
    res.json(await configService.getConfig());
  } catch (err) {
    next(err);
  }
};

// Manifest PWA généré dynamiquement à partir du branding de la boutique.
// Route enregistrée avant express.static dans server.js pour intercepter /manifest.json.
exports.getManifest = async (req, res, next) => {
  try {
    res.json(await configService.getManifest());
  } catch (err) {
    next(err);
  }
};

exports.update = async (req, res, next) => {
  try {
    const { nom, couleur_principale, couleur_secondaire } = req.body;
    await configService.updateConfig({ nom, couleur_principale, couleur_secondaire });
    res.json({ message: 'Configuration mise à jour.' });
  } catch (err) {
    if (err.code === 'INVALID') return res.status(422).json({ error: err.message });
    next(err);
  }
};
