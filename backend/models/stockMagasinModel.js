/**
 * stockMagasinModel.js — Requêtes SQL pour la table stock_magasin
 * (quantité en stock, par magasin et par produit — remplace produits.stock)
 */

const db = require('./db');

exports.getByMagasin = async (magasinId) => {
  const [rows] = await db.execute(
    `SELECT sm.produit_id, p.nom AS produit_nom, sm.quantite, sm.updated_at
     FROM stock_magasin sm
     JOIN produits p ON p.id = sm.produit_id
     WHERE sm.magasin_id = ? AND p.is_deleted = FALSE
     ORDER BY p.nom ASC`,
    [magasinId]
  );
  return rows;
};

// Magasins satellites ayant au moins un produit sous le seuil global stock_minimum
// (alerte dashboard — voir statsService.getDashboard).
exports.getMagasinsStockBas = async () => {
  const [rows] = await db.execute(
    `SELECT sm.magasin_id, m.nom AS magasin_nom, COUNT(*) AS nb_produits_bas
     FROM stock_magasin sm
     JOIN produits p ON p.id = sm.produit_id
     JOIN magasins m ON m.id = sm.magasin_id
     WHERE m.est_principale = FALSE AND m.is_active = TRUE
       AND p.is_deleted = FALSE AND sm.quantite <= p.stock_minimum
     GROUP BY sm.magasin_id, m.nom
     ORDER BY nb_produits_bas DESC`
  );
  return rows;
};

exports.getTotalQuantite = async (magasinId) => {
  const [[row]] = await db.execute(
    'SELECT COALESCE(SUM(quantite), 0) AS total FROM stock_magasin WHERE magasin_id = ?',
    [magasinId]
  );
  return row.total;
};

exports.getQuantite = async (magasinId, produitId) => {
  const [rows] = await db.execute(
    'SELECT quantite FROM stock_magasin WHERE magasin_id = ? AND produit_id = ? LIMIT 1',
    [magasinId, produitId]
  );
  return rows[0] ? rows[0].quantite : 0;
};

// Verrouille la ligne pour la durée de la transaction en cours (0 si absente, sans verrou dans ce cas).
exports.getQuantiteForUpdate = async (conn, magasinId, produitId) => {
  const [rows] = await conn.execute(
    'SELECT quantite FROM stock_magasin WHERE magasin_id = ? AND produit_id = ? FOR UPDATE',
    [magasinId, produitId]
  );
  return rows[0] ? rows[0].quantite : 0;
};

// Crée la ligne de stock d'un produit tout juste créé (jamais de doublon possible : produit_id neuf).
// quantiteGros n'a de sens que pour la boutique principale (0 sinon) ; le stock détail
// (quantite) est toujours dérivé = quantiteGros * unitesParGros (aucun carton entamé à la création).
exports.create = async (conn, magasinId, produitId, quantiteGros = 0, unitesParGros = 1) => {
  const quantite = quantiteGros * unitesParGros;
  await conn.execute(
    'INSERT INTO stock_magasin (magasin_id, produit_id, quantite, quantite_gros, unites_entamees) VALUES (?, ?, ?, ?, 0)',
    [magasinId, produitId, quantite, quantiteGros]
  );
};

// Ajuste la quantité (delta positif ou négatif) sans jamais passer sous zéro.
// Retourne le nombre de lignes affectées (0 = stock insuffisant ou ligne absente).
// Utilisé uniquement pour le pool unique des magasins satellites (jamais la boutique
// principale, où le stock détail est dérivé — voir consumeDetail/restoreDetail ci-dessous).
exports.adjust = async (conn, magasinId, produitId, delta) => {
  const [result] = await conn.execute(
    `UPDATE stock_magasin SET quantite = quantite + ?
     WHERE magasin_id = ? AND produit_id = ? AND quantite + ? >= 0`,
    [delta, magasinId, produitId, delta]
  );
  return result.affectedRows;
};

exports.getQuantiteGrosForUpdate = async (conn, magasinId, produitId) => {
  const [rows] = await conn.execute(
    'SELECT quantite_gros FROM stock_magasin WHERE magasin_id = ? AND produit_id = ? FOR UPDATE',
    [magasinId, produitId]
  );
  return rows[0] ? rows[0].quantite_gros : 0;
};

// Incrémente en créant la ligne si elle n'existe pas encore (premier ravitaillement
// d'un produit vers un magasin satellite qui n'a jamais reçu ce produit).
exports.incrementOrCreate = async (conn, magasinId, produitId, delta) => {
  await conn.execute(
    `INSERT INTO stock_magasin (magasin_id, produit_id, quantite) VALUES (?, ?, ?)
     ON DUPLICATE KEY UPDATE quantite = quantite + VALUES(quantite)`,
    [magasinId, produitId, delta]
  );
};

// Ajuste la quantité sans jamais bloquer, même si elle passe sous zéro — utilisé
// UNIQUEMENT par recouvrementService pour les magasins satellites (stock
// historique non inventorié : un recouvrement peut légitimement dépasser le
// stock enregistré). Ne jamais appeler avec la boutique principale.
exports.adjustAllowNegative = async (conn, magasinId, produitId, delta) => {
  await conn.execute(
    `INSERT INTO stock_magasin (magasin_id, produit_id, quantite) VALUES (?, ?, ?)
     ON DUPLICATE KEY UPDATE quantite = quantite + VALUES(quantite)`,
    [magasinId, produitId, delta]
  );
};

// ── Boutique principale : stock détail dérivé du stock gros ────────────────
// Le stock détail n'est plus un compteur indépendant : c'est toujours
// quantite_gros * unitesParGros + unites_entamees (reste du dernier carton entamé,
// toujours < unitesParGros), recalculé et repersisté dans `quantite` à chaque
// mutation ci-dessous — pour que tout code lisant juste `quantite`/`stock`
// (agrégats, dashboard, rapports, dropdowns) reste correct sans changement.

exports.getEtatForUpdate = async (conn, magasinId, produitId) => {
  const [rows] = await conn.execute(
    'SELECT quantite_gros, unites_entamees FROM stock_magasin WHERE magasin_id = ? AND produit_id = ? FOR UPDATE',
    [magasinId, produitId]
  );
  return rows[0]
    ? { quantiteGros: rows[0].quantite_gros, unitesEntamees: rows[0].unites_entamees }
    : { quantiteGros: 0, unitesEntamees: 0 };
};

// Stock détail-équivalent total, verrouillé — remplace getQuantiteForUpdate pour les
// checks de disponibilité en mode DETAIL à la boutique principale.
exports.getTotalDetailForUpdate = async (conn, magasinId, produitId, unitesParGros) => {
  const { quantiteGros, unitesEntamees } = await exports.getEtatForUpdate(conn, magasinId, produitId);
  return quantiteGros * unitesParGros + unitesEntamees;
};

async function persistEtat(conn, magasinId, produitId, quantiteGros, unitesEntamees, unitesParGros) {
  const quantite = quantiteGros * unitesParGros + unitesEntamees;
  await conn.execute(
    'UPDATE stock_magasin SET quantite_gros = ?, unites_entamees = ?, quantite = ? WHERE magasin_id = ? AND produit_id = ?',
    [quantiteGros, unitesEntamees, quantite, magasinId, produitId]
  );
}

// Vend/transfère N cartons entiers — n'affecte jamais le carton entamé.
// Retourne false si le stock gros est insuffisant (aucune écriture dans ce cas).
exports.consumeGros = async (conn, magasinId, produitId, qty, unitesParGros) => {
  const { quantiteGros, unitesEntamees } = await exports.getEtatForUpdate(conn, magasinId, produitId);
  if (quantiteGros < qty) return false;
  await persistEtat(conn, magasinId, produitId, quantiteGros - qty, unitesEntamees, unitesParGros);
  return true;
};

// Réintègre N cartons entiers (retour/annulation).
exports.restoreGros = async (conn, magasinId, produitId, qty, unitesParGros) => {
  const { quantiteGros, unitesEntamees } = await exports.getEtatForUpdate(conn, magasinId, produitId);
  await persistEtat(conn, magasinId, produitId, quantiteGros + qty, unitesEntamees, unitesParGros);
};

// Vend N unités détail : puise d'abord dans le carton entamé, puis en ouvre de nouveaux
// si besoin (ex: facteur=12, 8 cartons pleins + 3 entamées, vente de 5 -> 1 nouveau
// carton ouvert : 7 cartons pleins, 3+12-5=10 entamées). Retourne false si le stock
// détail-équivalent total est insuffisant (aucune écriture dans ce cas).
exports.consumeDetail = async (conn, magasinId, produitId, qty, unitesParGros) => {
  const { quantiteGros, unitesEntamees } = await exports.getEtatForUpdate(conn, magasinId, produitId);
  const total = quantiteGros * unitesParGros + unitesEntamees;
  if (qty > total) return false;

  let reste = unitesEntamees - qty;
  let newGros = quantiteGros;
  if (reste < 0) {
    const cartonsAOuvrir = Math.ceil(-reste / unitesParGros);
    newGros -= cartonsAOuvrir;
    reste = cartonsAOuvrir * unitesParGros + reste;
  }
  await persistEtat(conn, magasinId, produitId, newGros, reste, unitesParGros);
  return true;
};

// Réintègre N unités détail (retour/annulation) : comble d'abord le carton entamé,
// puis reforme des cartons pleins avec le surplus.
exports.restoreDetail = async (conn, magasinId, produitId, qty, unitesParGros) => {
  const { quantiteGros, unitesEntamees } = await exports.getEtatForUpdate(conn, magasinId, produitId);
  let entamees = unitesEntamees + qty;
  const cartonsFormes = Math.floor(entamees / unitesParGros);
  entamees %= unitesParGros;
  await persistEtat(conn, magasinId, produitId, quantiteGros + cartonsFormes, entamees, unitesParGros);
};
