-- ============================================================
-- Migration v2 — PharmaCie Pro
-- Exécuter APRÈS schema.sql si base déjà existante :
--   mysql -u root -p pharmacie < database/migration_v2.sql
-- ============================================================

USE pharmacie;

-- ------------------------------------------------------------
-- 1. Adapter les montants en GNF (entiers, pas de centimes)
-- ------------------------------------------------------------
ALTER TABLE medicaments
  MODIFY COLUMN prix DECIMAL(15,0) NOT NULL DEFAULT 0;

ALTER TABLE ventes
  MODIFY COLUMN prix_unitaire DECIMAL(15,0) NOT NULL DEFAULT 0,
  MODIFY COLUMN prix_total    DECIMAL(15,0) NOT NULL DEFAULT 0;

-- ------------------------------------------------------------
-- 2. Table fournisseurs
-- ------------------------------------------------------------
CREATE TABLE IF NOT EXISTS fournisseurs (
  id                INT           AUTO_INCREMENT PRIMARY KEY,
  nom               VARCHAR(150)  NOT NULL,
  telephone         VARCHAR(30)   DEFAULT NULL,
  email             VARCHAR(100)  DEFAULT NULL,
  adresse           TEXT          DEFAULT NULL,
  ville             VARCHAR(100)  DEFAULT NULL,
  pays              VARCHAR(100)  DEFAULT 'Guinée',
  contact_principal VARCHAR(100)  DEFAULT NULL,
  notes             TEXT          DEFAULT NULL,
  is_active         BOOLEAN       NOT NULL DEFAULT TRUE,
  created_at        TIMESTAMP     DEFAULT CURRENT_TIMESTAMP,
  updated_at        TIMESTAMP     DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  INDEX idx_nom (nom),
  INDEX idx_is_active (is_active)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ------------------------------------------------------------
-- 3. Lier les médicaments à un fournisseur
-- ------------------------------------------------------------
ALTER TABLE medicaments
  ADD COLUMN IF NOT EXISTS fournisseur_id INT DEFAULT NULL,
  ADD COLUMN IF NOT EXISTS prix_achat DECIMAL(15,0) DEFAULT NULL
    COMMENT 'Prix d''achat fournisseur (pour calcul marge)';

-- Ajout de la clé étrangère seulement si elle n'existe pas déjà
SET @fk_exists = (
  SELECT COUNT(*) FROM INFORMATION_SCHEMA.KEY_COLUMN_USAGE
  WHERE TABLE_SCHEMA = 'pharmacie'
    AND TABLE_NAME   = 'medicaments'
    AND COLUMN_NAME  = 'fournisseur_id'
    AND REFERENCED_TABLE_NAME = 'fournisseurs'
);
SET @sql = IF(@fk_exists = 0,
  'ALTER TABLE medicaments ADD FOREIGN KEY (fournisseur_id) REFERENCES fournisseurs(id) ON DELETE SET NULL',
  'SELECT 1'
);
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

-- ------------------------------------------------------------
-- 4. Table commandes (bons de commande fournisseurs)
-- ------------------------------------------------------------
CREATE TABLE IF NOT EXISTS commandes (
  id                    INT           AUTO_INCREMENT PRIMARY KEY,
  reference             VARCHAR(50)   UNIQUE,
  fournisseur_id        INT           NOT NULL,
  statut                ENUM('EN_ATTENTE','RECUE','PARTIELLE','ANNULEE') NOT NULL DEFAULT 'EN_ATTENTE',
  statut_paiement       ENUM('NON_PAYE','PARTIEL','PAYE') NOT NULL DEFAULT 'NON_PAYE',
  montant_total         DECIMAL(15,0) NOT NULL DEFAULT 0,
  montant_paye          DECIMAL(15,0) NOT NULL DEFAULT 0,
  date_commande         TIMESTAMP     DEFAULT CURRENT_TIMESTAMP,
  date_livraison_prevue DATE          DEFAULT NULL,
  date_livraison_reelle DATE          DEFAULT NULL,
  notes                 TEXT          DEFAULT NULL,
  created_by            INT           DEFAULT NULL,
  updated_at            TIMESTAMP     DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  INDEX idx_fournisseur (fournisseur_id),
  INDEX idx_statut (statut),
  INDEX idx_statut_paiement (statut_paiement),
  INDEX idx_date (date_commande),
  FOREIGN KEY (fournisseur_id) REFERENCES fournisseurs(id),
  FOREIGN KEY (created_by)     REFERENCES users(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ------------------------------------------------------------
-- 5. Table commandes_details (lignes de commande)
-- ------------------------------------------------------------
CREATE TABLE IF NOT EXISTS commandes_details (
  id                  INT           AUTO_INCREMENT PRIMARY KEY,
  commande_id         INT           NOT NULL,
  medicament_id       INT           NOT NULL,
  quantite_commandee  INT           NOT NULL,
  quantite_recue      INT           NOT NULL DEFAULT 0,
  prix_unitaire       DECIMAL(15,0) NOT NULL,
  INDEX idx_commande   (commande_id),
  INDEX idx_medicament (medicament_id),
  FOREIGN KEY (commande_id)   REFERENCES commandes(id)   ON DELETE CASCADE,
  FOREIGN KEY (medicament_id) REFERENCES medicaments(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ------------------------------------------------------------
-- 6. Table connexions (historique de connexion des users)
-- ------------------------------------------------------------
CREATE TABLE IF NOT EXISTS connexions (
  id          INT           AUTO_INCREMENT PRIMARY KEY,
  user_id     INT           NOT NULL,
  ip_address  VARCHAR(45)   DEFAULT NULL,
  user_agent  VARCHAR(500)  DEFAULT NULL,
  created_at  TIMESTAMP     DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_user (user_id),
  INDEX idx_date (created_at),
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

SELECT 'Migration v2 terminée avec succès.' AS Statut;
