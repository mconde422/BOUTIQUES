/**
 * magasinResponsableHistoriqueModel.js — Historique des responsables successifs
 * d'un magasin (une ligne par période, date_fin = NULL pour le responsable actuel)
 */

const db = require('./db');

exports.insert = async ({ magasin_id, responsable_nom, responsable_telephone, created_by }) => {
  const [result] = await db.execute(
    `INSERT INTO magasin_responsables_historique (magasin_id, responsable_nom, responsable_telephone, created_by)
     VALUES (?, ?, ?, ?)`,
    [magasin_id, responsable_nom, responsable_telephone || null, created_by]
  );
  return result.insertId;
};

exports.closeOpen = async (magasin_id) => {
  const [result] = await db.execute(
    `UPDATE magasin_responsables_historique SET date_fin = NOW() WHERE magasin_id = ? AND date_fin IS NULL`,
    [magasin_id]
  );
  return result.affectedRows;
};

exports.getByMagasin = async (magasin_id) => {
  const [rows] = await db.execute(
    `SELECT * FROM magasin_responsables_historique WHERE magasin_id = ? ORDER BY date_debut DESC`,
    [magasin_id]
  );
  return rows;
};
