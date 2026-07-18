/**
 * backupController.js — Sauvegarde et restauration de la base de données
 */

const backupService = require('../services/backupService');
const fs = require('fs');

exports.download = async (req, res, next) => {
  try {
    await backupService.generateDump(res);
  } catch (err) {
    next(err);
  }
};

exports.restore = async (req, res, next) => {
  if (!req.file) {
    return res.status(400).json({ error: 'Aucun fichier SQL fourni.' });
  }

  const filePath = req.file.path;

  // Confirmation explicite côté serveur : l'opération écrase la base actuelle.
  // S'ajoute aux confirmations déjà demandées côté frontend, ne les remplace pas.
  if (req.body.confirm !== 'RESTORE') {
    fs.unlink(filePath, () => {});
    return res.status(400).json({ error: 'Confirmation invalide. Le champ "confirm" doit valoir exactement RESTORE.' });
  }

  try {
    await backupService.restoreFromFile(filePath);
    res.json({ message: 'Base de données restaurée avec succès.' });
  } catch (err) {
    next(err);
  } finally {
    // Supprimer le fichier temporaire
    fs.unlink(filePath, () => {});
  }
};
