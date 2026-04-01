/**
 * fournisseurModel.js — Requêtes SQL pour la table fournisseurs
 */

const db = require('./db');

exports.getAll = async ({ search = '', actifOnly = false } = {}) => {
  const like = `%${search}%`;
  let where  = '(f.nom LIKE ? OR f.ville LIKE ? OR f.contact_principal LIKE ?)';
  const params = [like, like, like];

  if (actifOnly) {
    where += ' AND f.is_active = TRUE';
  }

  const [rows] = await db.execute(
    `SELECT f.*,
            COUNT(DISTINCT m.id)  AS nb_medicaments,
            COUNT(DISTINCT c.id)  AS nb_commandes,
            COALESCE(SUM(CASE WHEN c.statut_paiement != 'PAYE' AND c.statut != 'ANNULEE'
                              THEN c.montant_total - c.montant_paye ELSE 0 END), 0) AS montant_du
     FROM fournisseurs f
     LEFT JOIN medicaments m ON m.fournisseur_id = f.id AND m.is_deleted = FALSE
     LEFT JOIN commandes   c ON c.fournisseur_id = f.id
     WHERE ${where}
     GROUP BY f.id
     ORDER BY f.nom ASC`,
    params
  );
  return rows;
};

exports.getById = async (id) => {
  const [rows] = await db.execute(
    'SELECT * FROM fournisseurs WHERE id = ? LIMIT 1',
    [id]
  );
  return rows[0] || null;
};

exports.getDetail = async (id) => {
  const [fRows] = await db.execute(
    'SELECT * FROM fournisseurs WHERE id = ?', [id]
  );
  if (!fRows[0]) return null;
  const fournisseur = fRows[0];

  // Médicaments liés
  const [medicaments] = await db.execute(
    `SELECT id, nom, categorie, prix, prix_achat, stock, stock_minimum, date_expiration, is_deleted
     FROM medicaments WHERE fournisseur_id = ? ORDER BY nom ASC`,
    [id]
  );

  // Commandes
  const [commandes] = await db.execute(
    `SELECT c.*, u.username AS created_by_name
     FROM commandes c
     LEFT JOIN users u ON c.created_by = u.id
     WHERE c.fournisseur_id = ?
     ORDER BY c.date_commande DESC LIMIT 20`,
    [id]
  );

  // Statistiques financières
  const [[stats]] = await db.execute(
    `SELECT
       COUNT(*)                                             AS nb_commandes,
       COALESCE(SUM(montant_total), 0)                     AS total_commandes,
       COALESCE(SUM(montant_paye),  0)                     AS total_paye,
       COALESCE(SUM(montant_total) - SUM(montant_paye), 0) AS total_du
     FROM commandes
     WHERE fournisseur_id = ? AND statut != 'ANNULEE'`,
    [id]
  );

  return { fournisseur, medicaments, commandes, stats };
};

exports.create = async ({ nom, telephone, email, adresse, ville, pays, contact_principal, notes }) => {
  const [result] = await db.execute(
    `INSERT INTO fournisseurs (nom, telephone, email, adresse, ville, pays, contact_principal, notes)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
    [nom, telephone||null, email||null, adresse||null, ville||null, pays||'Guinée', contact_principal||null, notes||null]
  );
  return result.insertId;
};

exports.update = async (id, { nom, telephone, email, adresse, ville, pays, contact_principal, notes, is_active }) => {
  const [result] = await db.execute(
    `UPDATE fournisseurs
     SET nom=?, telephone=?, email=?, adresse=?, ville=?, pays=?, contact_principal=?, notes=?, is_active=?
     WHERE id=?`,
    [nom, telephone||null, email||null, adresse||null, ville||null, pays||'Guinée', contact_principal||null, notes||null, is_active !== false, id]
  );
  return result.affectedRows;
};

exports.remove = async (id) => {
  // Soft: désactiver plutôt que supprimer
  const [result] = await db.execute(
    'UPDATE fournisseurs SET is_active = FALSE WHERE id = ?', [id]
  );
  return result.affectedRows;
};
