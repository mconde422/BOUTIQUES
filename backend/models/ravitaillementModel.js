/**
 * ravitaillementModel.js — Requêtes SQL pour les ravitaillements (en-tête)
 * et leurs lignes (produits transférés, prix figés).
 */

const db = require('./db');

exports.insertRavitaillement = async (conn, { magasin_id, frais_transport, depense_id, notes, created_by }) => {
  const [result] = await conn.execute(
    `INSERT INTO ravitaillements (magasin_id, frais_transport, depense_id, notes, created_by)
     VALUES (?, ?, ?, ?, ?)`,
    [magasin_id, frais_transport || 0, depense_id || null, notes || null, created_by]
  );
  return result.insertId;
};

exports.insertLigne = async (conn, {
  ravitaillement_id, produit_id, quantite, prix_achat_fige, prix_vente_fige, unites_par_gros_fige, date_expiration_lot, montant_valeur_ligne, mode_vente,
}) => {
  const [result] = await conn.execute(
    `INSERT INTO ravitaillement_lignes
       (ravitaillement_id, produit_id, quantite, prix_achat_fige, prix_vente_fige, unites_par_gros_fige, date_expiration_lot, montant_valeur_ligne, mode_vente)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [ravitaillement_id, produit_id, quantite, prix_achat_fige, prix_vente_fige, unites_par_gros_fige || 1, date_expiration_lot || null, montant_valeur_ligne, mode_vente || 'GROS']
  );
  return result.insertId;
};

exports.getAll = async ({ page = 1, limit = 20, magasin_id = '', statut = '' } = {}) => {
  const safeLimit  = parseInt(limit)  || 20;
  const safePage   = parseInt(page)   || 1;
  const safeOffset = (safePage - 1) * safeLimit;

  let where = '1=1';
  const params = [];
  if (magasin_id) { where += ' AND r.magasin_id = ?'; params.push(magasin_id); }
  if (statut)     { where += ' AND r.statut = ?';     params.push(statut); }

  const [rows] = await db.execute(
    `SELECT SQL_CALC_FOUND_ROWS
       r.id, r.magasin_id, m.nom AS magasin_nom, r.statut,
       r.frais_transport, r.notes, r.created_at, u.username AS created_by_name,
       (SELECT COUNT(*) FROM ravitaillement_lignes WHERE ravitaillement_id = r.id) AS nb_lignes,
       (SELECT COALESCE(SUM(montant_valeur_ligne), 0) FROM ravitaillement_lignes WHERE ravitaillement_id = r.id) AS montant_total
     FROM ravitaillements r
     JOIN magasins m ON m.id = r.magasin_id
     JOIN users u ON r.created_by = u.id
     WHERE ${where}
     ORDER BY r.created_at DESC
     LIMIT ${safeLimit} OFFSET ${safeOffset}`,
    params
  );
  const [[{ total }]] = await db.execute('SELECT FOUND_ROWS() AS total');
  return { rows, total };
};

exports.getById = async (id) => {
  const [rRows] = await db.execute(
    `SELECT r.*, m.nom AS magasin_nom, u.username AS created_by_name, a.username AS annule_par_name
     FROM ravitaillements r
     JOIN magasins m ON m.id = r.magasin_id
     JOIN users u ON r.created_by = u.id
     LEFT JOIN users a ON r.annule_par = a.id
     WHERE r.id = ? LIMIT 1`,
    [id]
  );
  if (!rRows[0]) return null;

  const [lignes] = await db.execute(
    `SELECT rl.*, p.nom AS produit_nom
     FROM ravitaillement_lignes rl
     JOIN produits p ON p.id = rl.produit_id
     WHERE rl.ravitaillement_id = ?
     ORDER BY rl.id ASC`,
    [id]
  );

  return { ...rRows[0], lignes };
};

// Verrouille l'en-tête + les lignes pour une annulation (même transaction que le reversement).
exports.getByIdForUpdate = async (conn, id) => {
  const [rRows] = await conn.execute(
    'SELECT * FROM ravitaillements WHERE id = ? FOR UPDATE', [id]
  );
  if (!rRows[0]) return null;

  const [lignes] = await conn.execute(
    'SELECT * FROM ravitaillement_lignes WHERE ravitaillement_id = ? FOR UPDATE', [id]
  );

  return { ...rRows[0], lignes };
};

exports.annuler = async (conn, id, { annule_par, motif_annulation }) => {
  const [result] = await conn.execute(
    `UPDATE ravitaillements
     SET statut = 'ANNULE', annule_par = ?, annule_le = NOW(), motif_annulation = ?
     WHERE id = ?`,
    [annule_par, motif_annulation, id]
  );
  return result.affectedRows;
};
