/**
 * configService.js — Configuration dynamique de la boutique (nom, couleurs)
 */

const configModel = require('../models/configModel');

exports.getConfig = async () => {
  const config = await configModel.get();
  return {
    nom:               config?.nom || 'Ma Boutique',
    couleurPrincipale: config?.couleur_principale || '#2563eb',
    couleurSecondaire: config?.couleur_secondaire || '#1d4ed8',
    devise:            process.env.DEVISE || 'GNF',
  };
};

exports.getManifest = async () => {
  const config = await configModel.get();
  const nom = config?.nom || 'Ma Boutique';
  return {
    name: nom,
    short_name: nom,
    description: 'Système de gestion de boutique',
    start_url: '/',
    scope: '/',
    display: 'standalone',
    background_color: '#ffffff',
    theme_color: config?.couleur_principale || '#2563eb',
    icons: [
      { src: '/icons/icon.svg', sizes: 'any', type: 'image/svg+xml', purpose: 'any' },
    ],
  };
};

exports.updateConfig = async ({ nom, couleur_principale, couleur_secondaire }) => {
  if (!nom || !nom.trim()) {
    const err = new Error('Le nom de la boutique est requis.');
    err.code = 'INVALID';
    throw err;
  }
  return configModel.update({ nom: nom.trim(), couleur_principale, couleur_secondaire });
};
