/**
 * commandeModel.js — Requêtes SQL pour les commandes fournisseurs (Achats)
 * Tables : commandes_fournisseur (en-tête), commande_lignes (lignes)
 * — les noms de fichiers/fonctions internes restent "commande*", seul le libellé utilisateur est "Achats".
 */

const db = require('./db');
const stockMovementModel = require('./stockMovementModel');
const stockMagasinModel  = require('./stockMagasinModel');

// Id figé de la boutique principale (voir services/magasinService.js::getPrincipaleId).
const PRINCIPALE_ID = 1;

exports.getAll = async ({ page = 1, limit = 20, search = '', statut = '', statut_paiement = '' } = {}) => {
  const safeLimit  = parseInt(limit)  || 20;
  const safePage   = parseInt(page)   || 1;
  const safeOffset = (safePage - 1) * safeLimit;
  const like       = `%${search}%`;

  let filters = '(c.reference LIKE ? OR f.nom LIKE ?)';
  const params = [like, like];

  if (statut)           { filters += ' AND c.statut = ?';           params.push(statut); }
  if (statut_paiement)  { filters += ' AND c.statut_paiement = ?';  params.push(statut_paiement); }

  const [rows] = await db.execute(
    `SELECT SQL_CALC_FOUND_ROWS
       c.*, f.nom AS fournisseur_nom, u.username AS created_by_name,
       (SELECT COUNT(*) FROM commande_lignes WHERE commande_id = c.id) AS nb_lignes
     FROM commandes_fournisseur c
     JOIN fournisseurs f ON c.fournisseur_id = f.id
     LEFT JOIN users u ON c.created_by = u.id
     WHERE ${filters}
     ORDER BY c.date_commande DESC
     LIMIT ${safeLimit} OFFSET ${safeOffset}`,
    params
  );
  const [[{ total }]] = await db.execute('SELECT FOUND_ROWS() AS total');
  return { rows, total };
};

exports.getById = async (id) => {
  const [cRows] = await db.execute(
    `SELECT c.*, f.nom AS fournisseur_nom, f.telephone AS fournisseur_tel,
            u.username AS created_by_name
     FROM commandes_fournisseur c
     JOIN fournisseurs f ON c.fournisseur_id = f.id
     LEFT JOIN users u ON c.created_by = u.id
     WHERE c.id = ? LIMIT 1`,
    [id]
  );
  if (!cRows[0]) return null;

  const [details] = await db.execute(
    `SELECT cd.*, p.nom AS produit_nom, cat.nom AS categorie
     FROM commande_lignes cd
     JOIN produits p ON cd.produit_id = p.id
     JOIN categories cat ON cat.id = p.categorie_id
     WHERE cd.commande_id = ?`,
    [id]
  );

  return { ...cRows[0], details };
};

exports.create = async ({ fournisseur_id, reference, date_livraison_prevue, notes, created_by, details }) => {
  const conn = await db.getConnection();
  try {
    await conn.beginTransaction();

    // Générer référence auto si non fournie
    const ref = reference || `CMD-${Date.now()}`;

    const montant_total = details.reduce((s, d) => s + (d.quantite_commandee * d.prix_unitaire), 0);

    const [result] = await conn.execute(
      `INSERT INTO commandes_fournisseur (fournisseur_id, reference, montant_total, date_livraison_prevue, notes, created_by)
       VALUES (?, ?, ?, ?, ?, ?)`,
      [fournisseur_id, ref, montant_total, date_livraison_prevue||null, notes||null, created_by]
    );
    const commande_id = result.insertId;

    for (const d of details) {
      await conn.execute(
        `INSERT INTO commande_lignes (commande_id, produit_id, quantite_commandee, prix_unitaire)
         VALUES (?, ?, ?, ?)`,
        [commande_id, d.produit_id, d.quantite_commandee, d.prix_unitaire]
      );
    }

    await conn.commit();
    return commande_id;
  } catch (err) {
    await conn.rollback();
    throw err;
  } finally {
    conn.release();
  }
};

exports.updateStatut = async (id, { statut, statut_paiement, montant_paye, date_livraison_reelle, notes }) => {
  const [result] = await db.execute(
    `UPDATE commandes_fournisseur
     SET statut=COALESCE(?,statut), statut_paiement=COALESCE(?,statut_paiement),
         montant_paye=COALESCE(?,montant_paye), date_livraison_reelle=COALESCE(?,date_livraison_reelle),
         notes=COALESCE(?,notes)
     WHERE id=?`,
    [statut||null, statut_paiement||null, montant_paye||null, date_livraison_reelle||null, notes||null, id]
  );
  return result.affectedRows;
};

exports.getStatsDues = async () => {
  const [[row]] = await db.execute(
    `SELECT
       COUNT(*) AS nb_commandes_en_attente,
       COALESCE(SUM(montant_total - montant_paye), 0) AS total_montant_du
     FROM commandes_fournisseur
     WHERE statut != 'ANNULEE' AND statut_paiement != 'PAYE'`
  );
  return row;
};

// ── Réception d'une commande (Achats) ────────────────────────────
// Incrémente le stock, met à jour prix_achat et trace un mouvement RECEPTION pour chaque ligne reçue.
exports.recevoir = async (id, userId) => {
  const conn = await db.getConnection();
  try {
    await conn.beginTransaction();

    const [[commande]] = await conn.execute(
      'SELECT * FROM commandes_fournisseur WHERE id = ? FOR UPDATE', [id]
    );
    if (!commande) {
      await conn.rollback();
      return null;
    }
    if (commande.statut === 'RECUE') {
      await conn.rollback();
      const err = new Error('Cette commande a déjà été reçue.');
      err.code = 'CONFLICT';
      throw err;
    }
    if (commande.statut === 'ANNULEE') {
      await conn.rollback();
      const err = new Error('Impossible de recevoir une commande annulée.');
      err.code = 'CONFLICT';
      throw err;
    }

    const [lignes] = await conn.execute(
      'SELECT * FROM commande_lignes WHERE commande_id = ? FOR UPDATE', [id]
    );

    for (const ligne of lignes) {
      const aRecevoir = ligne.quantite_commandee - ligne.quantite_recue;
      if (aRecevoir <= 0) continue;

      await conn.execute(
        'UPDATE produits SET prix_achat = ? WHERE id = ?',
        [ligne.prix_unitaire, ligne.produit_id]
      );
      const [[prodFacteur]] = await conn.execute(
        'SELECT unites_par_gros FROM produits WHERE id = ?', [ligne.produit_id]
      );
      const facteur = parseInt(prodFacteur?.unites_par_gros, 10) || 1;
      await stockMagasinModel.restoreDetail(conn, PRINCIPALE_ID, ligne.produit_id, aRecevoir, facteur);
      await conn.execute(
        'UPDATE commande_lignes SET quantite_recue = quantite_commandee WHERE id = ?',
        [ligne.id]
      );
      await stockMovementModel.insertMovement(conn, {
        produit_id: ligne.produit_id,
        magasin_id: PRINCIPALE_ID,
        type: 'RECEPTION',
        delta: aRecevoir,
        motif: `Achat #${id}`,
        user_id: userId,
      });
    }

    await conn.execute(
      `UPDATE commandes_fournisseur SET statut = 'RECUE', date_livraison_reelle = NOW() WHERE id = ?`,
      [id]
    );

    await conn.commit();
    return true;
  } catch (err) {
    await conn.rollback();
    throw err;
  } finally {
    conn.release();
  }
};
