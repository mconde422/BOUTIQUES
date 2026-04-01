-- ============================================================
-- Pharmacie - Schéma de base de données
-- ============================================================

CREATE DATABASE IF NOT EXISTS pharmacie
  CHARACTER SET utf8mb4
  COLLATE utf8mb4_unicode_ci;

USE pharmacie;

-- ------------------------------------------------------------
-- Table : users
-- ------------------------------------------------------------
CREATE TABLE IF NOT EXISTS users (
  id         INT           AUTO_INCREMENT PRIMARY KEY,
  username   VARCHAR(50)   NOT NULL UNIQUE,
  password   VARCHAR(255)  NOT NULL,
  role       ENUM('ADMIN','EMPLOYE') NOT NULL DEFAULT 'EMPLOYE',
  created_at TIMESTAMP     DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_username (username)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ------------------------------------------------------------
-- Table : medicaments
-- ------------------------------------------------------------
CREATE TABLE IF NOT EXISTS medicaments (
  id               INT            AUTO_INCREMENT PRIMARY KEY,
  nom              VARCHAR(150)   NOT NULL,
  categorie        VARCHAR(100)   DEFAULT NULL,
  description      TEXT           DEFAULT NULL,
  prix             DECIMAL(10,2)  NOT NULL,
  stock            INT            NOT NULL DEFAULT 0,
  stock_minimum    INT            NOT NULL DEFAULT 10,
  date_expiration  DATE           DEFAULT NULL,
  is_deleted       BOOLEAN        NOT NULL DEFAULT FALSE,
  created_at       TIMESTAMP      DEFAULT CURRENT_TIMESTAMP,
  updated_at       TIMESTAMP      DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  INDEX idx_nom (nom),
  INDEX idx_stock (stock),
  INDEX idx_date_expiration (date_expiration),
  INDEX idx_is_deleted (is_deleted),
  INDEX idx_categorie (categorie)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ------------------------------------------------------------
-- Table : ventes
-- ------------------------------------------------------------
CREATE TABLE IF NOT EXISTS ventes (
  id             INT           AUTO_INCREMENT PRIMARY KEY,
  medicament_id  INT           NOT NULL,
  quantite       INT           NOT NULL,
  prix_unitaire  DECIMAL(10,2) NOT NULL,
  prix_total     DECIMAL(10,2) NOT NULL,
  vendeur_id     INT           NOT NULL,
  date_vente     TIMESTAMP     DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_medicament_id (medicament_id),
  INDEX idx_vendeur_id (vendeur_id),
  INDEX idx_date_vente (date_vente),
  FOREIGN KEY (medicament_id) REFERENCES medicaments(id),
  FOREIGN KEY (vendeur_id)    REFERENCES users(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
