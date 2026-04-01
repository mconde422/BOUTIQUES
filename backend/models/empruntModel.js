/**
 * empruntModel.js — Emprunts clients (crédit médicaments)
 */

const db = require('./db');

// Création automatique de la table au démarrage
;(async () => {
  try {
    await db.execute(`
      CREATE TABLE IF NOT EXISTS emprunts (
        id                INT AUTO_INCREMENT PRIMARY KEY,
        client_prenom     VARCHAR(100) NOT NULL,
        client_nom        VARCHAR(100) NOT NULL,
        client_age        INT,
        client_profession VARCHAR(150),
        client_adresse    VARCHAR(300),
        client_telephone  VARCHAR(50),
        description       TEXT,
        montant_total     DECIMAL(15,0) NOT NULL,
        montant_rembourse DECIMAL(15,0) NOT NULL DEFAULT 0,
        date_emprunt      DATE NOT NULL DEFAULT (CURDATE()),
        date_echeance     DATE NOT NULL,
        taux_penalite     DECIMAL(5,2)  NOT NULL DEFAULT 0,
        statut            ENUM('EN_ATTENTE','ACTIF','PARTIEL','SOLDE','ANNULE') DEFAULT 'EN_ATTENTE',
        created_by        INT NOT NULL,
        validated_by      INT,
        date_validation   DATETIME,
        notes             TEXT,
        created_at        DATETIME DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY (created_by)   REFERENCES users(id),
        FOREIGN KEY (validated_by) REFERENCES users(id) ON DELETE SET NULL
      )
    `);
  } catch (e) { /* table déjà existante */ }
})();

// ── Lecture ───────────────────────────────────────────────────

exports.getAll = async ({ statut = '', search = '' } = {}) => {
  let where  = '1=1';
  const params = [];

  if (statut) {
    where += ' AND e.statut = ?';
    params.push(statut);
  }
  if (search) {
    const like = `%${search}%`;
    where += ' AND (e.client_nom LIKE ? OR e.client_prenom LIKE ? OR e.client_telephone LIKE ?)';
    params.push(like, like, like);
  }

  const [rows] = await db.execute(
    `SELECT e.*,
            CONCAT(e.client_prenom, ' ', e.client_nom) AS client_fullname,
            u.username   AS createur,
            v.username   AS validateur,
            DATEDIFF(CURDATE(), e.date_echeance) AS jours_retard
     FROM emprunts e
     JOIN  users u ON u.id = e.created_by
     LEFT JOIN users v ON v.id = e.validated_by
     WHERE ${where}
     ORDER BY
       CASE e.statut WHEN 'EN_ATTENTE' THEN 0 WHEN 'ACTIF' THEN 1 WHEN 'PARTIEL' THEN 1 ELSE 2 END,
       e.date_echeance ASC`,
    params
  );
  return rows;
};

exports.getById = async (id) => {
  const [rows] = await db.execute(
    `SELECT e.*,
            CONCAT(e.client_prenom, ' ', e.client_nom) AS client_fullname,
            u.username AS createur,
            v.username AS validateur,
            DATEDIFF(CURDATE(), e.date_echeance) AS jours_retard
     FROM emprunts e
     JOIN  users u ON u.id = e.created_by
     LEFT JOIN users v ON v.id = e.validated_by
     WHERE e.id = ? LIMIT 1`,
    [id]
  );
  return rows[0] || null;
};

// ── Écriture ─────────────────────────────────────────────────

exports.create = async ({
  client_prenom, client_nom, client_age, client_profession,
  client_adresse, client_telephone,
  description, montant_total, date_emprunt, date_echeance,
  taux_penalite = 0, notes, created_by, role,
}) => {
  // Admin → ACTIF directement, Employé → EN_ATTENTE
  const statut = role === 'ADMIN' ? 'ACTIF' : 'EN_ATTENTE';
  const validated_by   = role === 'ADMIN' ? created_by : null;
  const date_validation = role === 'ADMIN' ? new Date() : null;

  const [result] = await db.execute(
    `INSERT INTO emprunts
       (client_prenom, client_nom, client_age, client_profession,
        client_adresse, client_telephone, description,
        montant_total, date_emprunt, date_echeance,
        taux_penalite, statut, notes, created_by, validated_by, date_validation)
     VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
    [
      client_prenom, client_nom, client_age || null, client_profession || null,
      client_adresse || null, client_telephone || null, description || null,
      montant_total, date_emprunt, date_echeance,
      taux_penalite || 0, statut, notes || null, created_by,
      validated_by, date_validation,
    ]
  );
  return result.insertId;
};

exports.update = async (id, {
  client_prenom, client_nom, client_age, client_profession,
  client_adresse, client_telephone,
  description, montant_total, date_emprunt, date_echeance,
  taux_penalite, notes,
}) => {
  const [result] = await db.execute(
    `UPDATE emprunts
     SET client_prenom=?, client_nom=?, client_age=?, client_profession=?,
         client_adresse=?, client_telephone=?,
         description=?, montant_total=?, date_emprunt=?, date_echeance=?,
         taux_penalite=?, notes=?
     WHERE id=? AND statut NOT IN ('SOLDE','ANNULE')`,
    [
      client_prenom, client_nom, client_age || null, client_profession || null,
      client_adresse || null, client_telephone || null,
      description || null, montant_total, date_emprunt, date_echeance,
      taux_penalite || 0, notes || null, id,
    ]
  );
  return result.affectedRows;
};

exports.valider = async (id, validated_by) => {
  const [result] = await db.execute(
    `UPDATE emprunts
     SET statut = 'ACTIF', validated_by = ?, date_validation = NOW()
     WHERE id = ? AND statut = 'EN_ATTENTE'`,
    [validated_by, id]
  );
  return result.affectedRows;
};

exports.refuser = async (id, { validated_by, notes }) => {
  const [result] = await db.execute(
    `UPDATE emprunts
     SET statut = 'ANNULE', validated_by = ?, date_validation = NOW(), notes = ?
     WHERE id = ? AND statut = 'EN_ATTENTE'`,
    [validated_by, notes || null, id]
  );
  return result.affectedRows;
};

exports.encaisser = async (id, montant_versement) => {
  const [[emp]] = await db.execute(
    `SELECT montant_total, montant_rembourse
     FROM emprunts WHERE id = ? AND statut IN ('ACTIF','PARTIEL')`,
    [id]
  );
  if (!emp) return 0;

  const nouveau = parseFloat(emp.montant_rembourse) + parseFloat(montant_versement);
  const total   = parseFloat(emp.montant_total);
  const statut  = nouveau >= total ? 'SOLDE' : 'PARTIEL';

  const [result] = await db.execute(
    `UPDATE emprunts SET montant_rembourse = ?, statut = ? WHERE id = ?`,
    [Math.min(nouveau, total), statut, id]
  );
  return result.affectedRows;
};

exports.annuler = async (id) => {
  const [result] = await db.execute(
    `UPDATE emprunts SET statut = 'ANNULE' WHERE id = ? AND statut NOT IN ('SOLDE','ANNULE')`,
    [id]
  );
  return result.affectedRows;
};

// ── Statistiques ─────────────────────────────────────────────

exports.getStats = async () => {
  const [[global]] = await db.execute(`
    SELECT
      COUNT(*)                                                              AS total,
      COUNT(CASE WHEN statut = 'EN_ATTENTE' THEN 1 END)                    AS en_attente,
      COUNT(CASE WHEN statut IN ('ACTIF','PARTIEL') THEN 1 END)            AS en_cours,
      COUNT(CASE WHEN statut = 'SOLDE'  THEN 1 END)                        AS soldes,
      COUNT(CASE WHEN statut = 'ANNULE' THEN 1 END)                        AS annules,
      COALESCE(SUM(CASE WHEN statut IN ('ACTIF','PARTIEL')
                        THEN montant_total - montant_rembourse END), 0)     AS total_du,
      COALESCE(SUM(montant_rembourse), 0)                                   AS total_encaisse,
      COUNT(CASE WHEN statut IN ('ACTIF','PARTIEL')
                  AND date_echeance < CURDATE() THEN 1 END)                 AS en_retard,
      COALESCE(SUM(CASE WHEN statut IN ('ACTIF','PARTIEL')
                         AND date_echeance < CURDATE()
                         THEN montant_total - montant_rembourse END), 0)    AS montant_retard
    FROM emprunts
  `);
  return global;
};
