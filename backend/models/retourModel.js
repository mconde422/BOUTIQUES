/**
 * retourModel.js — Requêtes SQL pour les retours clients (garantie)
 */

const db = require('./db');
const stockMovementModel = require('./stockMovementModel');
const stockMagasinModel  = require('./stockMagasinModel');

// Id figé de la boutique principale (voir services/magasinService.js::getPrincipaleId).
const PRINCIPALE_ID = 1;

exports.getAll = async ({ page = 1, limit = 20, createdBy = null } = {}) => {
  const safeLimit  = parseInt(limit)  || 20;
  const safePage   = parseInt(page)   || 1;
  const safeOffset = (safePage - 1) * safeLimit;

  let where  = '1=1';
  const params = [];
  if (createdBy) { where += ' AND r.created_by = ?'; params.push(createdBy); }

  const [rows] = await db.execute(
    `SELECT SQL_CALC_FOUND_ROWS
       r.*, t.numero_ticket, v.quantite AS quantite_vendue, t.created_at AS date_vente,
       p.nom AS produit_nom, u.username AS created_by_name
     FROM retours r
     JOIN ventes v ON r.vente_id = v.id
     JOIN transactions t ON v.transaction_id = t.id
     JOIN produits p ON v.produit_id = p.id
     JOIN users u ON r.created_by = u.id
     WHERE ${where}
     ORDER BY r.created_at DESC
     LIMIT ${safeLimit} OFFSET ${safeOffset}`,
    params
  );
  const [[{ total }]] = await db.execute('SELECT FOUND_ROWS() AS total');
  return { rows, total };
};

// Crée un retour dans une transaction : verrouille la vente, vérifie la garantie et la
// quantité restante, met à jour le stock si remis_en_stock, et enregistre le retour.
exports.create = async ({ vente_id, quantite, montant_rembourse, motif, remis_en_stock, created_by, isAdmin }) => {
  const conn = await db.getConnection();
  try {
    await conn.beginTransaction();

    const [[vente]] = await conn.execute(
      `SELECT v.*, t.created_at AS date_vente, t.vendeur_id, p.duree_garantie_jours, p.id AS produit_id, p.unites_par_gros
       FROM ventes v
       JOIN transactions t ON v.transaction_id = t.id
       JOIN produits p ON v.produit_id = p.id
       WHERE v.id = ? FOR UPDATE`,
      [vente_id]
    );

    if (!vente) {
      const err = new Error('Vente introuvable.');
      err.code = 'NOT_FOUND';
      throw err;
    }

    if (!isAdmin && vente.vendeur_id !== created_by) {
      const err = new Error('Vous ne pouvez retourner que vos propres ventes.');
      err.code = 'FORBIDDEN';
      throw err;
    }

    const [[{ dejaRetourne }]] = await conn.execute(
      `SELECT COALESCE(SUM(quantite), 0) AS dejaRetourne FROM retours WHERE vente_id = ? FOR UPDATE`,
      [vente_id]
    );

    const qteDisponible = vente.quantite - dejaRetourne;
    if (quantite > qteDisponible) {
      const err = new Error(`Quantité à retourner supérieure à la quantité restante (${qteDisponible}).`);
      err.code = 'INVALID';
      throw err;
    }

    if (vente.duree_garantie_jours === null) {
      const err = new Error('Aucune garantie définie pour ce produit : retour impossible.');
      err.code = 'INVALID';
      throw err;
    }

    const limite = new Date(vente.date_vente);
    limite.setDate(limite.getDate() + vente.duree_garantie_jours);
    if (new Date() > limite) {
      const err = new Error('Le délai de garantie est dépassé pour cette vente.');
      err.code = 'INVALID';
      throw err;
    }

    const [result] = await conn.execute(
      `INSERT INTO retours (vente_id, quantite, montant_rembourse, motif, remis_en_stock, created_by)
       VALUES (?, ?, ?, ?, ?, ?)`,
      [vente_id, quantite, montant_rembourse, motif || null, !!remis_en_stock, created_by]
    );

    if (remis_en_stock) {
      // Réintègre dans le même stock (gros ou détail) que celui décrémenté à la vente —
      // un carton vendu puis retourné doit revenir dans le stock gros, pas s'ajouter au détail.
      const facteur = parseInt(vente.unites_par_gros, 10) || 1;
      if (vente.mode_vente === 'GROS') {
        await stockMagasinModel.restoreGros(conn, PRINCIPALE_ID, vente.produit_id, quantite, facteur);
      } else {
        await stockMagasinModel.restoreDetail(conn, PRINCIPALE_ID, vente.produit_id, quantite, facteur);
      }
      // Trace le mouvement de stock (même transaction, cohérent avec le retour lui-même)
      await stockMovementModel.insertMovement(conn, {
        produit_id: vente.produit_id,
        magasin_id: PRINCIPALE_ID,
        type: 'RETOUR',
        delta: quantite,
        motif: motif || `Retour vente #${vente_id}`,
        user_id: created_by,
      });
    }

    await conn.commit();
    return result.insertId;
  } catch (err) {
    if (conn) { try { await conn.rollback(); } catch (_) {} }
    throw err;
  } finally {
    conn.release();
  }
};

exports.getRembourseTotalPeriode = async ({ dateDebut = '', dateFin = '' } = {}) => {
  let where = '1=1';
  const params = [];
  if (dateDebut) { where += ' AND DATE(created_at) >= ?'; params.push(dateDebut); }
  if (dateFin)   { where += ' AND DATE(created_at) <= ?'; params.push(dateFin); }

  const [[row]] = await db.execute(
    `SELECT COALESCE(SUM(montant_rembourse), 0) AS total FROM retours WHERE ${where}`,
    params
  );
  return row.total;
};
