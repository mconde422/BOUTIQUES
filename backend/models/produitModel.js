/**
 * produitModel.js — Requêtes SQL pour la table produits
 */

const db = require('./db');
const stockMagasinModel = require('./stockMagasinModel');

// Id figé de la boutique principale (voir services/magasinService.js::getPrincipaleId).
// Les modèles ne dépendent pas des services : dupliqué ici volontairement.
const PRINCIPALE_ID = 1;

const SELECT_FIELDS = `
  p.id, p.nom, p.categorie_id, c.nom AS categorie, p.description,
  p.prix_vente_gros, p.prix_vente_detail, p.unites_par_gros,
  COALESCE(sm.quantite, 0) AS stock,
  COALESCE(sm.quantite_gros, 0) AS stock_gros,
  COALESCE(sm.unites_entamees, 0) AS unites_entamees,
  p.stock_minimum, p.date_expiration, p.fournisseur_id, p.prix_achat,
  p.duree_garantie_jours, p.is_deleted, p.created_at, p.updated_at
`;
const STOCK_JOIN = `LEFT JOIN stock_magasin sm ON sm.produit_id = p.id AND sm.magasin_id = ${PRINCIPALE_ID}`;

exports.getAll = async ({ search = '', page = 1, limit = 20, categorie_id = '' } = {}) => {
  const safeLimit  = parseInt(limit)  || 20;
  const safePage   = parseInt(page)   || 1;
  const safeOffset = (safePage - 1) * safeLimit;
  const like       = `%${search}%`;

  const [rows] = await db.execute(
    `SELECT SQL_CALC_FOUND_ROWS ${SELECT_FIELDS}
     FROM produits p
     JOIN categories c ON c.id = p.categorie_id
     ${STOCK_JOIN}
     WHERE p.is_deleted = FALSE
       AND p.nom LIKE ?
       AND (? = '' OR p.categorie_id = ?)
     ORDER BY p.nom ASC
     LIMIT ${safeLimit} OFFSET ${safeOffset}`,
    [like, categorie_id, categorie_id]
  );

  const [[{ total }]] = await db.execute('SELECT FOUND_ROWS() AS total');
  return { rows, total };
};

exports.getById = async (id) => {
  const [rows] = await db.execute(
    `SELECT ${SELECT_FIELDS}
     FROM produits p
     JOIN categories c ON c.id = p.categorie_id
     ${STOCK_JOIN}
     WHERE p.id = ? AND p.is_deleted = FALSE LIMIT 1`,
    [id]
  );
  return rows[0] || null;
};

exports.create = async ({ nom, categorie_id, description, prix_vente_gros, prix_vente_detail, unites_par_gros, stock_gros, stock_minimum, date_expiration, fournisseur_id, prix_achat, duree_garantie_jours }) => {
  const conn = await db.getConnection();
  try {
    await conn.beginTransaction();

    const facteur = parseInt(unites_par_gros, 10) || 1;
    const [result] = await conn.execute(
      `INSERT INTO produits (nom, categorie_id, description, prix_vente_gros, prix_vente_detail, unites_par_gros, stock_minimum, date_expiration, fournisseur_id, prix_achat, duree_garantie_jours)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [nom, categorie_id, description || null, prix_vente_gros, prix_vente_detail, facteur, stock_minimum || 10, date_expiration || null, fournisseur_id || null, prix_achat || null, duree_garantie_jours || null]
    );
    const produitId = result.insertId;

    // Le stock détail n'est plus saisi : il est dérivé (quantiteGros * facteur), voir
    // stockMagasinModel.create.
    await stockMagasinModel.create(conn, PRINCIPALE_ID, produitId, parseInt(stock_gros, 10) || 0, facteur);

    await conn.commit();
    return produitId;
  } catch (err) {
    await conn.rollback();
    throw err;
  } finally {
    conn.release();
  }
};

// Le stock n'est plus modifiable ici : voir produitService.addStockMovement (mouvement AJUSTEMENT tracé).
exports.update = async (id, { nom, categorie_id, description, prix_vente_gros, prix_vente_detail, unites_par_gros, stock_minimum, date_expiration, fournisseur_id, prix_achat, duree_garantie_jours }) => {
  const conn = await db.getConnection();
  try {
    await conn.beginTransaction();

    const facteur = parseInt(unites_par_gros, 10) || 1;
    const [result] = await conn.execute(
      `UPDATE produits
       SET nom = ?, categorie_id = ?, description = ?, prix_vente_gros = ?, prix_vente_detail = ?, unites_par_gros = ?, stock_minimum = ?, date_expiration = ?, fournisseur_id = ?, prix_achat = ?, duree_garantie_jours = ?
       WHERE id = ? AND is_deleted = FALSE`,
      [nom, categorie_id, description || null, prix_vente_gros, prix_vente_detail, facteur, stock_minimum || 10, date_expiration || null, fournisseur_id || null, prix_achat || null, duree_garantie_jours || null, id]
    );

    if (result.affectedRows) {
      // Resynchronise le stock détail de la boutique principale avec le facteur (peut
      // avoir changé) : renormalise le carton entamé pour qu'il reste < facteur. Sans
      // effet si le facteur n'a pas changé (recalcul idempotent).
      const [[row]] = await conn.execute(
        'SELECT quantite_gros, unites_entamees FROM stock_magasin WHERE magasin_id = ? AND produit_id = ? FOR UPDATE',
        [PRINCIPALE_ID, id]
      );
      if (row) {
        const extra = Math.floor(row.unites_entamees / facteur);
        const newGros = row.quantite_gros + extra;
        const newEntamees = row.unites_entamees % facteur;
        const quantite = newGros * facteur + newEntamees;
        await conn.execute(
          'UPDATE stock_magasin SET quantite_gros = ?, unites_entamees = ?, quantite = ? WHERE magasin_id = ? AND produit_id = ?',
          [newGros, newEntamees, quantite, PRINCIPALE_ID, id]
        );
      }
    }

    await conn.commit();
    return result.affectedRows;
  } catch (err) {
    await conn.rollback();
    throw err;
  } finally {
    conn.release();
  }
};

exports.softDelete = async (id) => {
  const [result] = await db.execute(
    'UPDATE produits SET is_deleted = TRUE WHERE id = ?',
    [id]
  );
  return result.affectedRows;
};

exports.getStockAlertes = async () => {
  const [rows] = await db.execute(
    `SELECT p.id, p.nom, COALESCE(sm.quantite, 0) AS stock, p.stock_minimum, c.nom AS categorie
     FROM produits p
     JOIN categories c ON c.id = p.categorie_id
     ${STOCK_JOIN}
     WHERE p.is_deleted = FALSE AND COALESCE(sm.quantite, 0) <= p.stock_minimum
     ORDER BY stock ASC`
  );
  return rows;
};

exports.getExpirationAlertes = async (joursAvant = 30) => {
  const [rows] = await db.execute(
    `SELECT p.id, p.nom, p.date_expiration, COALESCE(sm.quantite, 0) AS stock, c.nom AS categorie
     FROM produits p
     JOIN categories c ON c.id = p.categorie_id
     ${STOCK_JOIN}
     WHERE p.is_deleted = FALSE
       AND p.date_expiration IS NOT NULL
       AND p.date_expiration <= DATE_ADD(CURDATE(), INTERVAL ? DAY)
     ORDER BY p.date_expiration ASC`,
    [joursAvant]
  );
  return rows;
};
