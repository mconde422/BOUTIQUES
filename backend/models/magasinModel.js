/**
 * magasinModel.js — Requêtes SQL pour la table magasins
 */

const db = require('./db');

exports.getAll = async ({ search = '', actifOnly = false } = {}) => {
  const like = `%${search}%`;
  let where = '(nom LIKE ? OR responsable_nom LIKE ?)';
  const params = [like, like];

  if (actifOnly) {
    where += ' AND is_active = TRUE';
  }

  const [rows] = await db.execute(
    `SELECT * FROM magasins WHERE ${where} ORDER BY est_principale DESC, nom ASC`,
    params
  );
  return rows;
};

exports.getById = async (id) => {
  const [rows] = await db.execute('SELECT * FROM magasins WHERE id = ? LIMIT 1', [id]);
  return rows[0] || null;
};

exports.getPrincipale = async () => {
  const [rows] = await db.execute('SELECT * FROM magasins WHERE est_principale = TRUE LIMIT 1');
  return rows[0] || null;
};

exports.create = async ({ nom, adresse, telephone, responsable_nom, responsable_telephone, valeur_initiale }) => {
  const valeur = valeur_initiale || 0;
  const [result] = await db.execute(
    `INSERT INTO magasins (nom, adresse, telephone, responsable_nom, responsable_telephone, valeur_initiale, valeur_actuelle)
     VALUES (?, ?, ?, ?, ?, ?, ?)`,
    [nom, adresse || null, telephone || null, responsable_nom || null, responsable_telephone || null, valeur, valeur]
  );
  return result.insertId;
};

// Ajuste le solde de valeur du magasin (delta positif ou négatif, sans garde —
// peut devenir négatif librement, symétriquement au stock d'un magasin satellite).
exports.adjustValeurActuelle = async (conn, id, delta) => {
  await conn.execute('UPDATE magasins SET valeur_actuelle = valeur_actuelle + ? WHERE id = ?', [delta, id]);
};

exports.update = async (id, { nom, adresse, telephone, responsable_nom, responsable_telephone, is_active }) => {
  const [result] = await db.execute(
    `UPDATE magasins
     SET nom = ?, adresse = ?, telephone = ?, responsable_nom = ?, responsable_telephone = ?, is_active = ?
     WHERE id = ?`,
    [nom, adresse || null, telephone || null, responsable_nom || null, responsable_telephone || null, is_active !== false, id]
  );
  return result.affectedRows;
};

exports.remove = async (id) => {
  // Soft: désactiver plutôt que supprimer
  const [result] = await db.execute('UPDATE magasins SET is_active = FALSE WHERE id = ?', [id]);
  return result.affectedRows;
};

// Magasins satellites actifs dont la valeur est tombée en négatif (alerte dashboard).
exports.getMagasinsValeurBasse = async () => {
  const [rows] = await db.execute(
    `SELECT id, nom, valeur_actuelle
     FROM magasins
     WHERE est_principale = FALSE AND is_active = TRUE AND valeur_actuelle < 0
     ORDER BY valeur_actuelle ASC`
  );
  return rows;
};
