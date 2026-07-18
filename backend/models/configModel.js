/**
 * configModel.js — Configuration dynamique de la boutique (nom, couleurs)
 */

const db = require('./db');

exports.get = async () => {
  const [rows] = await db.execute('SELECT * FROM boutique_config WHERE id = 1 LIMIT 1');
  return rows[0] || null;
};

exports.update = async ({ nom, couleur_principale, couleur_secondaire }) => {
  const [result] = await db.execute(
    `UPDATE boutique_config
     SET nom = ?, couleur_principale = ?, couleur_secondaire = ?
     WHERE id = 1`,
    [nom, couleur_principale, couleur_secondaire]
  );
  return result.affectedRows;
};
