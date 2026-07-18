/**
 * demandeRavitaillementModel.js — Requêtes SQL pour les demandes de ravitaillement
 */

const db = require('./db');

exports.getAll = async ({ page = 1, limit = 20, magasin_id = '', statut = '' } = {}) => {
  const safeLimit  = parseInt(limit)  || 20;
  const safePage   = parseInt(page)   || 1;
  const safeOffset = (safePage - 1) * safeLimit;

  let where = '1=1';
  const params = [];
  if (magasin_id) { where += ' AND d.magasin_id = ?'; params.push(magasin_id); }
  if (statut)     { where += ' AND d.statut = ?';     params.push(statut); }

  const [rows] = await db.execute(
    `SELECT SQL_CALC_FOUND_ROWS
       d.*, m.nom AS magasin_nom, u.username AS created_by_name, ub.username AS updated_by_name
     FROM demandes_ravitaillement d
     JOIN magasins m ON m.id = d.magasin_id
     JOIN users u ON d.created_by = u.id
     LEFT JOIN users ub ON d.updated_by = ub.id
     WHERE ${where}
     ORDER BY d.created_at DESC
     LIMIT ${safeLimit} OFFSET ${safeOffset}`,
    params
  );
  const [[{ total }]] = await db.execute('SELECT FOUND_ROWS() AS total');
  return { rows, total };
};

exports.getById = async (id) => {
  const [rows] = await db.execute(
    `SELECT d.*, m.nom AS magasin_nom, u.username AS created_by_name, ub.username AS updated_by_name
     FROM demandes_ravitaillement d
     JOIN magasins m ON m.id = d.magasin_id
     JOIN users u ON d.created_by = u.id
     LEFT JOIN users ub ON d.updated_by = ub.id
     WHERE d.id = ? LIMIT 1`,
    [id]
  );
  return rows[0] || null;
};

exports.create = async ({ magasin_id, description, notes, created_by }) => {
  const [result] = await db.execute(
    `INSERT INTO demandes_ravitaillement (magasin_id, description, notes, created_by)
     VALUES (?, ?, ?, ?)`,
    [magasin_id, description, notes || null, created_by]
  );
  return result.insertId;
};

// Édition libre du texte, réservée aux demandes encore EN_ATTENTE (vérifié par le service).
exports.update = async (id, { description, notes, updated_by }) => {
  const [result] = await db.execute(
    `UPDATE demandes_ravitaillement
     SET description = ?, notes = ?, updated_by = ?
     WHERE id = ? AND statut = 'EN_ATTENTE'`,
    [description, notes || null, updated_by, id]
  );
  return result.affectedRows;
};

exports.refuser = async (id, updated_by) => {
  const [result] = await db.execute(
    `UPDATE demandes_ravitaillement SET statut = 'REFUSEE', updated_by = ? WHERE id = ? AND statut = 'EN_ATTENTE'`,
    [updated_by, id]
  );
  return result.affectedRows;
};

exports.annuler = async (id, updated_by) => {
  const [result] = await db.execute(
    `UPDATE demandes_ravitaillement SET statut = 'ANNULEE', updated_by = ? WHERE id = ? AND statut = 'EN_ATTENTE'`,
    [updated_by, id]
  );
  return result.affectedRows;
};

// ── Utilisé dans la même transaction qu'un ravitaillement (voir ravitaillementService) ──

exports.getByIdForUpdate = async (conn, id) => {
  const [rows] = await conn.execute(
    `SELECT * FROM demandes_ravitaillement WHERE id = ? FOR UPDATE`, [id]
  );
  return rows[0] || null;
};

exports.marquerValidee = async (conn, id, ravitaillement_id, updated_by) => {
  const [result] = await conn.execute(
    `UPDATE demandes_ravitaillement
     SET statut = 'VALIDEE', ravitaillement_id = ?, updated_by = ?
     WHERE id = ? AND statut = 'EN_ATTENTE'`,
    [ravitaillement_id, updated_by, id]
  );
  return result.affectedRows;
};
