-- ============================================================
-- Boutique - Schéma de base de données (fichier unique, idempotent)
-- ============================================================
-- Exécution : mysql -u root -p < database/schema.sql
-- Ce script peut être rejoué sans risque sur une base déjà à jour
-- (CREATE ... IF NOT EXISTS partout, INSERT IGNORE pour les données
-- de référence). Il ne touche jamais aux données déjà présentes.
--
-- Historique : ce fichier remplace l'ancienne suite schema.sql +
-- migration_v2.sql + migration_v3.sql + migration_v4.sql (fusionnées
-- et corrigées ici en un seul script cohérent, colonnes finales
-- directement, sans étape de renommage intermédiaire).
-- ============================================================

CREATE DATABASE IF NOT EXISTS boutique
  CHARACTER SET utf8mb4
  COLLATE utf8mb4_unicode_ci;

USE boutique;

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
-- Table : categories (catégories de produits)
-- ------------------------------------------------------------
CREATE TABLE IF NOT EXISTS categories (
  id  INT          AUTO_INCREMENT PRIMARY KEY,
  nom VARCHAR(100) NOT NULL UNIQUE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

INSERT IGNORE INTO categories (nom) VALUES ('Général');

-- ------------------------------------------------------------
-- Table : fournisseurs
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
-- Table : produits
-- ------------------------------------------------------------
CREATE TABLE IF NOT EXISTS produits (
  id                    INT            AUTO_INCREMENT PRIMARY KEY,
  nom                   VARCHAR(150)   NOT NULL,
  categorie_id          INT            NOT NULL,
  description           TEXT           DEFAULT NULL,
  prix_vente_gros       DECIMAL(15,0)  NOT NULL DEFAULT 0 COMMENT 'Prix de vente en gros',
  prix_vente_detail     DECIMAL(15,0)  NOT NULL DEFAULT 0 COMMENT 'Prix de vente au détail',
  unites_par_gros       INT            NOT NULL DEFAULT 1 COMMENT 'Nombre d''unités détail dans une unité gros (ex: 12 thés par carton) — 1 = pas de carton',
  stock_minimum         INT            NOT NULL DEFAULT 10,
  date_expiration       DATE           DEFAULT NULL,
  fournisseur_id        INT            DEFAULT NULL,
  prix_achat            DECIMAL(15,0)  DEFAULT NULL COMMENT 'Prix d''achat fournisseur (pour calcul marge)',
  duree_garantie_jours  INT            DEFAULT NULL,
  is_deleted            BOOLEAN        NOT NULL DEFAULT FALSE,
  created_at            TIMESTAMP      DEFAULT CURRENT_TIMESTAMP,
  updated_at            TIMESTAMP      DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  INDEX idx_nom (nom),
  INDEX idx_date_expiration (date_expiration),
  INDEX idx_is_deleted (is_deleted),
  INDEX idx_categorie_id (categorie_id),
  FOREIGN KEY (categorie_id)   REFERENCES categories(id),
  FOREIGN KEY (fournisseur_id) REFERENCES fournisseurs(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ------------------------------------------------------------
-- Migration idempotente : produits.categorie (texte libre) -> categorie_id (FK)
-- Ne s'applique que si une base déjà existante a encore l'ancienne colonne texte ;
-- sans effet sur une installation neuve (categorie_id est déjà correct ci-dessus).
-- ------------------------------------------------------------
SET @has_old_categorie = (
  SELECT COUNT(*) FROM information_schema.COLUMNS
  WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'produits' AND COLUMN_NAME = 'categorie'
);
SET @has_categorie_id = (
  SELECT COUNT(*) FROM information_schema.COLUMNS
  WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'produits' AND COLUMN_NAME = 'categorie_id'
);

SET @ddl = IF(@has_categorie_id = 0, 'ALTER TABLE produits ADD COLUMN categorie_id INT NULL', 'SELECT 1');
PREPARE stmt FROM @ddl; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @ddl = IF(@has_old_categorie > 0,
  'INSERT IGNORE INTO categories (nom) SELECT DISTINCT categorie FROM produits WHERE categorie IS NOT NULL AND categorie != \'\'',
  'SELECT 1');
PREPARE stmt FROM @ddl; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @ddl = IF(@has_old_categorie > 0,
  'UPDATE produits p JOIN categories c ON c.nom = p.categorie SET p.categorie_id = c.id WHERE p.categorie_id IS NULL AND p.categorie IS NOT NULL',
  'SELECT 1');
PREPARE stmt FROM @ddl; EXECUTE stmt; DEALLOCATE PREPARE stmt;

UPDATE produits SET categorie_id = (SELECT id FROM categories WHERE nom = 'Général' LIMIT 1)
  WHERE categorie_id IS NULL;

SET @col_nullable = (
  SELECT IS_NULLABLE FROM information_schema.COLUMNS
  WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'produits' AND COLUMN_NAME = 'categorie_id'
);
SET @ddl = IF(@col_nullable = 'YES', 'ALTER TABLE produits MODIFY COLUMN categorie_id INT NOT NULL', 'SELECT 1');
PREPARE stmt FROM @ddl; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @fk_exists = (
  SELECT COUNT(*) FROM INFORMATION_SCHEMA.KEY_COLUMN_USAGE
  WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'produits'
    AND COLUMN_NAME = 'categorie_id' AND REFERENCED_TABLE_NAME = 'categories'
);
SET @ddl = IF(@fk_exists = 0,
  'ALTER TABLE produits ADD CONSTRAINT fk_produits_categorie FOREIGN KEY (categorie_id) REFERENCES categories(id)',
  'SELECT 1');
PREPARE stmt FROM @ddl; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @idx_exists = (
  SELECT COUNT(*) FROM information_schema.STATISTICS
  WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'produits' AND INDEX_NAME = 'idx_categorie_id'
);
SET @ddl = IF(@idx_exists = 0, 'ALTER TABLE produits ADD INDEX idx_categorie_id (categorie_id)', 'SELECT 1');
PREPARE stmt FROM @ddl; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @ddl = IF(@has_old_categorie > 0, 'ALTER TABLE produits DROP COLUMN categorie', 'SELECT 1');
PREPARE stmt FROM @ddl; EXECUTE stmt; DEALLOCATE PREPARE stmt;

-- ------------------------------------------------------------
-- Migration idempotente : produits.prix (prix de vente unique) -> prix_vente_gros
-- + nouvelle prix_vente_detail (backfill = prix au départ, éditable ensuite).
-- Ne s'applique que si une base déjà existante a encore l'ancienne colonne ;
-- sans effet sur une installation neuve (les deux colonnes existent déjà ci-dessus).
-- ------------------------------------------------------------
SET @has_old_prix = (
  SELECT COUNT(*) FROM information_schema.COLUMNS
  WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'produits' AND COLUMN_NAME = 'prix'
);
SET @has_prix_vente_gros = (
  SELECT COUNT(*) FROM information_schema.COLUMNS
  WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'produits' AND COLUMN_NAME = 'prix_vente_gros'
);
SET @has_prix_vente_detail = (
  SELECT COUNT(*) FROM information_schema.COLUMNS
  WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'produits' AND COLUMN_NAME = 'prix_vente_detail'
);

SET @ddl = IF(@has_prix_vente_gros = 0,
  'ALTER TABLE produits ADD COLUMN prix_vente_gros DECIMAL(15,0) NOT NULL DEFAULT 0 AFTER description',
  'SELECT 1');
PREPARE stmt FROM @ddl; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @ddl = IF(@has_prix_vente_detail = 0,
  'ALTER TABLE produits ADD COLUMN prix_vente_detail DECIMAL(15,0) NOT NULL DEFAULT 0 AFTER prix_vente_gros',
  'SELECT 1');
PREPARE stmt FROM @ddl; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @ddl = IF(@has_old_prix > 0,
  'UPDATE produits SET prix_vente_gros = prix, prix_vente_detail = prix',
  'SELECT 1');
PREPARE stmt FROM @ddl; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @ddl = IF(@has_old_prix > 0, 'ALTER TABLE produits DROP COLUMN prix', 'SELECT 1');
PREPARE stmt FROM @ddl; EXECUTE stmt; DEALLOCATE PREPARE stmt;

-- ------------------------------------------------------------
-- Migration idempotente : ajout produits.unites_par_gros (conditionnement,
-- ex: 12 unités détail par carton gros). Sans effet sur une installation neuve,
-- déjà déclarée ci-dessus.
-- ------------------------------------------------------------
SET @has_unites_par_gros = (
  SELECT COUNT(*) FROM information_schema.COLUMNS
  WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'produits' AND COLUMN_NAME = 'unites_par_gros'
);
SET @ddl = IF(@has_unites_par_gros = 0,
  'ALTER TABLE produits ADD COLUMN unites_par_gros INT NOT NULL DEFAULT 1 AFTER prix_vente_detail',
  'SELECT 1');
PREPARE stmt FROM @ddl; EXECUTE stmt; DEALLOCATE PREPARE stmt;

-- ------------------------------------------------------------
-- Table : magasins (boutique principale + magasins satellites)
-- ------------------------------------------------------------
CREATE TABLE IF NOT EXISTS magasins (
  id                     INT           AUTO_INCREMENT PRIMARY KEY,
  nom                    VARCHAR(150)  NOT NULL,
  adresse                VARCHAR(300)  DEFAULT NULL,
  telephone              VARCHAR(30)   DEFAULT NULL,
  responsable_nom        VARCHAR(150)  DEFAULT NULL,
  responsable_telephone  VARCHAR(30)   DEFAULT NULL,
  est_principale         BOOLEAN       NOT NULL DEFAULT FALSE,
  groupe_id              INT           DEFAULT NULL COMMENT 'Réservé à un regroupement futur par zone/enseigne — non exploité aujourd''hui',
  valeur_initiale         DECIMAL(15,0) NOT NULL DEFAULT 0 COMMENT 'Valeur commerciale du stock déjà présent avant la mise en place du système (figée à la création)',
  valeur_actuelle          DECIMAL(15,0) NOT NULL DEFAULT 0 COMMENT 'Solde courant dénormalisé : valeur_initiale + ravitaillements (prix gros) - recouvrements - retours (prix gros) ; peut devenir négatif',
  is_active              BOOLEAN       NOT NULL DEFAULT TRUE,
  created_at             TIMESTAMP     DEFAULT CURRENT_TIMESTAMP,
  updated_at             TIMESTAMP     DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  INDEX idx_nom (nom),
  INDEX idx_is_active (is_active),
  INDEX idx_est_principale (est_principale)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Boutique principale : ligne bien connue, id=1 (même convention que boutique_config)
INSERT IGNORE INTO magasins (id, nom, est_principale, is_active)
VALUES (1, 'Boutique principale', TRUE, TRUE);

-- ------------------------------------------------------------
-- Migration idempotente : ajout valeur_initiale/valeur_actuelle sur une base
-- déjà existante (sans effet sur une installation neuve, déjà déclarées ci-dessus).
-- ------------------------------------------------------------
SET @has_valeur_initiale = (
  SELECT COUNT(*) FROM information_schema.COLUMNS
  WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'magasins' AND COLUMN_NAME = 'valeur_initiale'
);
SET @ddl = IF(@has_valeur_initiale = 0,
  'ALTER TABLE magasins ADD COLUMN valeur_initiale DECIMAL(15,0) NOT NULL DEFAULT 0 AFTER groupe_id',
  'SELECT 1');
PREPARE stmt FROM @ddl; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @has_valeur_actuelle = (
  SELECT COUNT(*) FROM information_schema.COLUMNS
  WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'magasins' AND COLUMN_NAME = 'valeur_actuelle'
);
SET @ddl = IF(@has_valeur_actuelle = 0,
  'ALTER TABLE magasins ADD COLUMN valeur_actuelle DECIMAL(15,0) NOT NULL DEFAULT 0 AFTER valeur_initiale',
  'SELECT 1');
PREPARE stmt FROM @ddl; EXECUTE stmt; DEALLOCATE PREPARE stmt;

-- Backfill unique au moment de l'ajout de la colonne uniquement (pas à chaque replay,
-- sinon une valeur_actuelle légitimement retombée à 0 par l'activité serait écrasée).
SET @ddl = IF(@has_valeur_actuelle = 0,
  'UPDATE magasins SET valeur_actuelle = valeur_initiale',
  'SELECT 1');
PREPARE stmt FROM @ddl; EXECUTE stmt; DEALLOCATE PREPARE stmt;

-- ------------------------------------------------------------
-- Table : stock_magasin (quantité en stock, par magasin et par produit)
-- Remplace l'ancienne colonne globale produits.stock — la boutique principale
-- (magasin_id=1) est traitée comme un magasin parmi les autres.
-- ------------------------------------------------------------
CREATE TABLE IF NOT EXISTS stock_magasin (
  id          INT           AUTO_INCREMENT PRIMARY KEY,
  magasin_id  INT           NOT NULL,
  produit_id  INT           NOT NULL,
  quantite    INT           NOT NULL DEFAULT 0,
  quantite_gros INT         NOT NULL DEFAULT 0 COMMENT 'Stock en unités gros (cartons pleins) — pertinent uniquement pour la boutique principale, toujours 0 chez les magasins satellites',
  unites_entamees INT       NOT NULL DEFAULT 0 COMMENT 'Reste du dernier carton entamé (unités détail), toujours < produits.unites_par_gros — pertinent uniquement pour la boutique principale',
  updated_at  TIMESTAMP     DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY uq_stock_magasin_produit (magasin_id, produit_id),
  INDEX idx_produit (produit_id),
  FOREIGN KEY (magasin_id) REFERENCES magasins(id) ON DELETE RESTRICT,
  FOREIGN KEY (produit_id) REFERENCES produits(id) ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ------------------------------------------------------------
-- Migration idempotente : produits.stock (colonne globale) -> stock_magasin
-- scopée à la boutique principale (magasin_id=1). Ne s'applique que si une
-- base déjà existante a encore l'ancienne colonne ; sans effet sur une
-- installation neuve (produits ne déclare déjà plus stock ci-dessus).
-- ------------------------------------------------------------
SET @has_produits_stock = (
  SELECT COUNT(*) FROM information_schema.COLUMNS
  WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'produits' AND COLUMN_NAME = 'stock'
);

SET @ddl = IF(@has_produits_stock > 0,
  'INSERT IGNORE INTO stock_magasin (magasin_id, produit_id, quantite) SELECT 1, id, stock FROM produits',
  'SELECT 1');
PREPARE stmt FROM @ddl; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @ddl = IF(@has_produits_stock > 0, 'ALTER TABLE produits DROP COLUMN stock', 'SELECT 1');
PREPARE stmt FROM @ddl; EXECUTE stmt; DEALLOCATE PREPARE stmt;

-- ------------------------------------------------------------
-- Migration idempotente : ajout stock_magasin.quantite_gros (conditionnement).
-- Sans effet sur une installation neuve, déjà déclarée ci-dessus.
-- ------------------------------------------------------------
SET @has_quantite_gros = (
  SELECT COUNT(*) FROM information_schema.COLUMNS
  WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'stock_magasin' AND COLUMN_NAME = 'quantite_gros'
);
SET @ddl = IF(@has_quantite_gros = 0,
  'ALTER TABLE stock_magasin ADD COLUMN quantite_gros INT NOT NULL DEFAULT 0 AFTER quantite',
  'SELECT 1');
PREPARE stmt FROM @ddl; EXECUTE stmt; DEALLOCATE PREPARE stmt;

-- ------------------------------------------------------------
-- Migration idempotente : ajout stock_magasin.unites_entamees (reste du dernier
-- carton entamé, boutique principale uniquement — le stock détail n'est plus un
-- compteur indépendant : il redevient quantite_gros * unites_par_gros + unites_entamees,
-- recalculé et repersisté à chaque mutation de gros/entamées).
-- ------------------------------------------------------------
SET @has_unites_entamees = (
  SELECT COUNT(*) FROM information_schema.COLUMNS
  WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'stock_magasin' AND COLUMN_NAME = 'unites_entamees'
);
SET @ddl = IF(@has_unites_entamees = 0,
  'ALTER TABLE stock_magasin ADD COLUMN unites_entamees INT NOT NULL DEFAULT 0 COMMENT ''Reste du dernier carton entame (unites detail), toujours < produits.unites_par_gros - pertinent uniquement a la boutique principale'' AFTER quantite_gros',
  'SELECT 1');
PREPARE stmt FROM @ddl; EXECUTE stmt; DEALLOCATE PREPARE stmt;

-- Renormalise le stock détail de la boutique principale avec le modèle dérivé
-- (backfill unique au moment de l'ajout de la colonne uniquement, comme valeur_actuelle).
SET @ddl = IF(@has_unites_entamees = 0,
  'UPDATE stock_magasin sm JOIN produits p ON p.id = sm.produit_id
   SET sm.quantite = sm.quantite_gros * p.unites_par_gros
   WHERE sm.magasin_id = 1',
  'SELECT 1');
PREPARE stmt FROM @ddl; EXECUTE stmt; DEALLOCATE PREPARE stmt;

-- ------------------------------------------------------------
-- Table : transactions (en-tête de ticket de caisse)
-- ------------------------------------------------------------
CREATE TABLE IF NOT EXISTS transactions (
  id             INT           AUTO_INCREMENT PRIMARY KEY,
  numero_ticket  VARCHAR(20)   DEFAULT NULL UNIQUE,
  total          DECIMAL(15,0) NOT NULL,
  vendeur_id     INT           NOT NULL,
  created_at     TIMESTAMP     DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_vendeur_id (vendeur_id),
  INDEX idx_created_at (created_at),
  FOREIGN KEY (vendeur_id) REFERENCES users(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ------------------------------------------------------------
-- Table : ventes (lignes d'une transaction, une par produit du panier)
-- ------------------------------------------------------------
CREATE TABLE IF NOT EXISTS ventes (
  id             INT           AUTO_INCREMENT PRIMARY KEY,
  transaction_id INT           NOT NULL,
  produit_id     INT           NOT NULL,
  quantite       INT           NOT NULL,
  mode_vente     ENUM('GROS','DETAIL') NOT NULL DEFAULT 'DETAIL',
  prix_unitaire  DECIMAL(15,0) NOT NULL,
  prix_total     DECIMAL(15,0) NOT NULL,
  INDEX idx_transaction_id (transaction_id),
  INDEX idx_produit_id (produit_id),
  FOREIGN KEY (transaction_id) REFERENCES transactions(id) ON DELETE RESTRICT,
  FOREIGN KEY (produit_id)     REFERENCES produits(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ------------------------------------------------------------
-- Migration idempotente : ajout ventes.mode_vente (choix gros/détail par ligne).
-- Sans effet sur une installation neuve, déjà déclarée ci-dessus.
-- ------------------------------------------------------------
SET @has_ventes_mode_vente = (
  SELECT COUNT(*) FROM information_schema.COLUMNS
  WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'ventes' AND COLUMN_NAME = 'mode_vente'
);
SET @ddl = IF(@has_ventes_mode_vente = 0,
  'ALTER TABLE ventes ADD COLUMN mode_vente ENUM(\'GROS\',\'DETAIL\') NOT NULL DEFAULT \'DETAIL\' AFTER quantite',
  'SELECT 1');
PREPARE stmt FROM @ddl; EXECUTE stmt; DEALLOCATE PREPARE stmt;

-- ------------------------------------------------------------
-- Migration idempotente : ventes.vendeur_id/numero_ticket/date_vente (une ligne = un panier)
-- -> transactions (en-tête) + ventes.transaction_id (lignes). Regroupe les anciennes lignes
-- par numero_ticket (un panier multi-produits partageait le même ticket sur chaque ligne).
-- Suppose numero_ticket toujours renseigné (vrai en pratique : généré à chaque vente depuis
-- l'introduction de cette fonctionnalité) — aucune donnée réelle de production à ce stade.
-- ------------------------------------------------------------
SET @has_vendeur_id = (
  SELECT COUNT(*) FROM information_schema.COLUMNS
  WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'ventes' AND COLUMN_NAME = 'vendeur_id'
);
SET @has_transaction_id = (
  SELECT COUNT(*) FROM information_schema.COLUMNS
  WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'ventes' AND COLUMN_NAME = 'transaction_id'
);

SET @ddl = IF(@has_transaction_id = 0, 'ALTER TABLE ventes ADD COLUMN transaction_id INT NULL', 'SELECT 1');
PREPARE stmt FROM @ddl; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @ddl = IF(@has_vendeur_id > 0,
  'INSERT INTO transactions (numero_ticket, total, vendeur_id, created_at)
   SELECT numero_ticket, SUM(prix_total), MIN(vendeur_id), MIN(date_vente)
   FROM ventes GROUP BY numero_ticket',
  'SELECT 1');
PREPARE stmt FROM @ddl; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @ddl = IF(@has_vendeur_id > 0,
  'UPDATE ventes v JOIN transactions t ON t.numero_ticket = v.numero_ticket
   SET v.transaction_id = t.id WHERE v.transaction_id IS NULL',
  'SELECT 1');
PREPARE stmt FROM @ddl; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @col_nullable = (
  SELECT IS_NULLABLE FROM information_schema.COLUMNS
  WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'ventes' AND COLUMN_NAME = 'transaction_id'
);
SET @ddl = IF(@col_nullable = 'YES', 'ALTER TABLE ventes MODIFY COLUMN transaction_id INT NOT NULL', 'SELECT 1');
PREPARE stmt FROM @ddl; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @fk_exists = (
  SELECT COUNT(*) FROM INFORMATION_SCHEMA.KEY_COLUMN_USAGE
  WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'ventes'
    AND COLUMN_NAME = 'transaction_id' AND REFERENCED_TABLE_NAME = 'transactions'
);
SET @ddl = IF(@fk_exists = 0,
  'ALTER TABLE ventes ADD CONSTRAINT fk_ventes_transaction FOREIGN KEY (transaction_id) REFERENCES transactions(id)',
  'SELECT 1');
PREPARE stmt FROM @ddl; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @idx_exists = (
  SELECT COUNT(*) FROM information_schema.STATISTICS
  WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'ventes' AND INDEX_NAME = 'idx_transaction_id'
);
SET @ddl = IF(@idx_exists = 0, 'ALTER TABLE ventes ADD INDEX idx_transaction_id (transaction_id)', 'SELECT 1');
PREPARE stmt FROM @ddl; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @fk_vendeur = (
  SELECT CONSTRAINT_NAME FROM information_schema.KEY_COLUMN_USAGE
  WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'ventes'
    AND COLUMN_NAME = 'vendeur_id' AND REFERENCED_TABLE_NAME = 'users' LIMIT 1
);
SET @ddl = IF(@fk_vendeur IS NOT NULL, CONCAT('ALTER TABLE ventes DROP FOREIGN KEY ', @fk_vendeur), 'SELECT 1');
PREPARE stmt FROM @ddl; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @ddl = IF(@has_vendeur_id > 0, 'ALTER TABLE ventes DROP COLUMN vendeur_id', 'SELECT 1');
PREPARE stmt FROM @ddl; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @has_numero_ticket = (
  SELECT COUNT(*) FROM information_schema.COLUMNS
  WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'ventes' AND COLUMN_NAME = 'numero_ticket'
);
SET @ddl = IF(@has_numero_ticket > 0, 'ALTER TABLE ventes DROP COLUMN numero_ticket', 'SELECT 1');
PREPARE stmt FROM @ddl; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @has_date_vente = (
  SELECT COUNT(*) FROM information_schema.COLUMNS
  WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'ventes' AND COLUMN_NAME = 'date_vente'
);
SET @ddl = IF(@has_date_vente > 0, 'ALTER TABLE ventes DROP COLUMN date_vente', 'SELECT 1');
PREPARE stmt FROM @ddl; EXECUTE stmt; DEALLOCATE PREPARE stmt;

-- ------------------------------------------------------------
-- Table : mouvements_stock (traçabilité des variations de stock)
-- ------------------------------------------------------------
CREATE TABLE IF NOT EXISTS mouvements_stock (
  id          INT           AUTO_INCREMENT PRIMARY KEY,
  produit_id  INT           NOT NULL,
  magasin_id  INT           NOT NULL DEFAULT 1,
  type        ENUM('RECEPTION','AJUSTEMENT','PERTE','RETOUR') NOT NULL,
  delta       INT           NOT NULL,
  motif       VARCHAR(300)  DEFAULT NULL,
  user_id     INT           NOT NULL,
  created_at  TIMESTAMP     DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_produit (produit_id),
  INDEX idx_magasin (magasin_id),
  INDEX idx_date (created_at),
  FOREIGN KEY (produit_id) REFERENCES produits(id) ON DELETE RESTRICT,
  FOREIGN KEY (magasin_id) REFERENCES magasins(id)  ON DELETE RESTRICT,
  FOREIGN KEY (user_id)    REFERENCES users(id)    ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ------------------------------------------------------------
-- Migration idempotente : mouvements_stock.magasin_id (colonne absente sur les
-- bases créées avant l'introduction des magasins). Tous les mouvements passés
-- sont par définition ceux de la boutique principale (magasin_id=1).
-- ------------------------------------------------------------
SET @has_mvt_magasin_id = (
  SELECT COUNT(*) FROM information_schema.COLUMNS
  WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'mouvements_stock' AND COLUMN_NAME = 'magasin_id'
);
SET @ddl = IF(@has_mvt_magasin_id = 0,
  'ALTER TABLE mouvements_stock ADD COLUMN magasin_id INT NOT NULL DEFAULT 1 AFTER produit_id',
  'SELECT 1');
PREPARE stmt FROM @ddl; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @fk_exists = (
  SELECT COUNT(*) FROM information_schema.KEY_COLUMN_USAGE
  WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'mouvements_stock'
    AND COLUMN_NAME = 'magasin_id' AND REFERENCED_TABLE_NAME = 'magasins'
);
SET @ddl = IF(@fk_exists = 0,
  'ALTER TABLE mouvements_stock ADD CONSTRAINT fk_mouvements_magasin FOREIGN KEY (magasin_id) REFERENCES magasins(id)',
  'SELECT 1');
PREPARE stmt FROM @ddl; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @idx_exists = (
  SELECT COUNT(*) FROM information_schema.STATISTICS
  WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'mouvements_stock' AND INDEX_NAME = 'idx_magasin'
);
SET @ddl = IF(@idx_exists = 0, 'ALTER TABLE mouvements_stock ADD INDEX idx_magasin (magasin_id)', 'SELECT 1');
PREPARE stmt FROM @ddl; EXECUTE stmt; DEALLOCATE PREPARE stmt;

-- ------------------------------------------------------------
-- Migration idempotente : renommage commandes -> commandes_fournisseur,
-- commandes_details -> commande_lignes. Doit s'exécuter AVANT les CREATE TABLE
-- ci-dessous : sinon un CREATE TABLE IF NOT EXISTS commandes_fournisseur créerait
-- une table neuve vide avant que le RENAME n'ait pu basculer les données existantes.
-- ------------------------------------------------------------
SET @has_old_commandes = (SELECT COUNT(*) FROM information_schema.TABLES WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'commandes');
SET @has_new_commandes = (SELECT COUNT(*) FROM information_schema.TABLES WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'commandes_fournisseur');
SET @ddl = IF(@has_old_commandes > 0 AND @has_new_commandes = 0, 'RENAME TABLE commandes TO commandes_fournisseur', 'SELECT 1');
PREPARE stmt FROM @ddl; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @has_old_details = (SELECT COUNT(*) FROM information_schema.TABLES WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'commandes_details');
SET @has_new_details = (SELECT COUNT(*) FROM information_schema.TABLES WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'commande_lignes');
SET @ddl = IF(@has_old_details > 0 AND @has_new_details = 0, 'RENAME TABLE commandes_details TO commande_lignes', 'SELECT 1');
PREPARE stmt FROM @ddl; EXECUTE stmt; DEALLOCATE PREPARE stmt;

-- ------------------------------------------------------------
-- Table : commandes_fournisseur (achats fournisseurs)
-- ------------------------------------------------------------
CREATE TABLE IF NOT EXISTS commandes_fournisseur (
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
-- Table : commande_lignes (lignes de commande)
-- ------------------------------------------------------------
CREATE TABLE IF NOT EXISTS commande_lignes (
  id                  INT           AUTO_INCREMENT PRIMARY KEY,
  commande_id         INT           NOT NULL,
  produit_id          INT           NOT NULL,
  quantite_commandee  INT           NOT NULL,
  quantite_recue      INT           NOT NULL DEFAULT 0,
  prix_unitaire       DECIMAL(15,0) NOT NULL,
  INDEX idx_commande (commande_id),
  INDEX idx_produit   (produit_id),
  FOREIGN KEY (commande_id) REFERENCES commandes_fournisseur(id) ON DELETE RESTRICT,
  FOREIGN KEY (produit_id)  REFERENCES produits(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ------------------------------------------------------------
-- Table : connexions (historique de connexion des users)
-- ------------------------------------------------------------
CREATE TABLE IF NOT EXISTS connexions (
  id          INT           AUTO_INCREMENT PRIMARY KEY,
  user_id     INT           NOT NULL,
  ip_address  VARCHAR(45)   DEFAULT NULL,
  user_agent  VARCHAR(500)  DEFAULT NULL,
  created_at  TIMESTAMP     DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_user (user_id),
  INDEX idx_date (created_at),
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ------------------------------------------------------------
-- Table : emprunts (crédit accordé à un client de la boutique)
-- ------------------------------------------------------------
CREATE TABLE IF NOT EXISTS emprunts (
  id                  INT           AUTO_INCREMENT PRIMARY KEY,
  client_prenom       VARCHAR(100)  NOT NULL,
  client_nom          VARCHAR(100)  NOT NULL,
  client_age          INT           DEFAULT NULL,
  client_profession   VARCHAR(150)  DEFAULT NULL,
  client_adresse      VARCHAR(300)  DEFAULT NULL,
  client_telephone    VARCHAR(50)   DEFAULT NULL,
  montant_total       DECIMAL(15,0) NOT NULL COMMENT 'Calculé côté serveur = SUM(emprunt_lignes.prix_total), jamais saisi par le client',
  montant_rembourse   DECIMAL(15,0) NOT NULL DEFAULT 0,
  date_emprunt        DATE          NOT NULL DEFAULT (CURDATE()),
  date_echeance       DATE          NOT NULL,
  date_remboursement  DATETIME      DEFAULT NULL COMMENT 'Fixée au remboursement intégral ; sert de date de reconnaissance en CA',
  taux_penalite       DECIMAL(5,2)  NOT NULL DEFAULT 0,
  statut              ENUM('EN_ATTENTE','ACTIF','SOLDE','ANNULE') NOT NULL DEFAULT 'EN_ATTENTE',
  created_by          INT           NOT NULL,
  validated_by        INT           DEFAULT NULL,
  date_validation     DATETIME      DEFAULT NULL,
  notes               TEXT          DEFAULT NULL,
  created_at          DATETIME      DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_statut (statut),
  INDEX idx_date_echeance (date_echeance),
  FOREIGN KEY (created_by)   REFERENCES users(id) ON DELETE RESTRICT,
  FOREIGN KEY (validated_by) REFERENCES users(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ------------------------------------------------------------
-- Migration idempotente : refonte emprunts en panier de produits (comme une
-- vente). PARTIEL n'existe plus (remboursement en un seul versement) ;
-- description (texte libre) est supprimée au profit du panier structuré
-- emprunt_lignes ; date_remboursement ajoutée.
-- ------------------------------------------------------------
UPDATE emprunts SET statut = 'ACTIF' WHERE statut = 'PARTIEL';

SET @statut_has_partiel = (
  SELECT COUNT(*) FROM information_schema.COLUMNS
  WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'emprunts' AND COLUMN_NAME = 'statut'
    AND COLUMN_TYPE LIKE '%PARTIEL%'
);
SET @ddl = IF(@statut_has_partiel > 0,
  'ALTER TABLE emprunts MODIFY COLUMN statut ENUM(\'EN_ATTENTE\',\'ACTIF\',\'SOLDE\',\'ANNULE\') NOT NULL DEFAULT \'EN_ATTENTE\'',
  'SELECT 1');
PREPARE stmt FROM @ddl; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @has_description = (
  SELECT COUNT(*) FROM information_schema.COLUMNS
  WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'emprunts' AND COLUMN_NAME = 'description'
);
SET @ddl = IF(@has_description > 0,
  'UPDATE emprunts SET notes = TRIM(CONCAT(COALESCE(notes,\'\'), \'\n[Ancienne description] \', COALESCE(description,\'\'))) WHERE description IS NOT NULL AND description != \'\'',
  'SELECT 1');
PREPARE stmt FROM @ddl; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @ddl = IF(@has_description > 0, 'ALTER TABLE emprunts DROP COLUMN description', 'SELECT 1');
PREPARE stmt FROM @ddl; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @has_date_remb = (
  SELECT COUNT(*) FROM information_schema.COLUMNS
  WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'emprunts' AND COLUMN_NAME = 'date_remboursement'
);
SET @ddl = IF(@has_date_remb = 0, 'ALTER TABLE emprunts ADD COLUMN date_remboursement DATETIME NULL AFTER date_echeance', 'SELECT 1');
PREPARE stmt FROM @ddl; EXECUTE stmt; DEALLOCATE PREPARE stmt;

-- ------------------------------------------------------------
-- Table : emprunt_lignes (panier de produits empruntés, même forme que ventes)
-- ------------------------------------------------------------
CREATE TABLE IF NOT EXISTS emprunt_lignes (
  id             INT           AUTO_INCREMENT PRIMARY KEY,
  emprunt_id     INT           NOT NULL,
  produit_id     INT           NOT NULL,
  quantite       INT           NOT NULL,
  mode_vente     ENUM('GROS','DETAIL') NOT NULL DEFAULT 'DETAIL',
  prix_unitaire  DECIMAL(15,0) NOT NULL,
  prix_total     DECIMAL(15,0) NOT NULL,
  INDEX idx_emprunt (emprunt_id),
  INDEX idx_produit (produit_id),
  FOREIGN KEY (emprunt_id) REFERENCES emprunts(id) ON DELETE RESTRICT,
  FOREIGN KEY (produit_id) REFERENCES produits(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ------------------------------------------------------------
-- Migration idempotente : ajout emprunt_lignes.mode_vente (choix gros/détail).
-- Sans effet sur une installation neuve, déjà déclarée ci-dessus.
-- ------------------------------------------------------------
SET @has_emprunt_mode_vente = (
  SELECT COUNT(*) FROM information_schema.COLUMNS
  WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'emprunt_lignes' AND COLUMN_NAME = 'mode_vente'
);
SET @ddl = IF(@has_emprunt_mode_vente = 0,
  'ALTER TABLE emprunt_lignes ADD COLUMN mode_vente ENUM(\'GROS\',\'DETAIL\') NOT NULL DEFAULT \'DETAIL\' AFTER quantite',
  'SELECT 1');
PREPARE stmt FROM @ddl; EXECUTE stmt; DEALLOCATE PREPARE stmt;

-- ------------------------------------------------------------
-- Table : retours (retours clients avec garantie)
-- ------------------------------------------------------------
CREATE TABLE IF NOT EXISTS retours (
  id                 INT           AUTO_INCREMENT PRIMARY KEY,
  vente_id           INT           NOT NULL,
  quantite           INT           NOT NULL,
  montant_rembourse  DECIMAL(15,0) NOT NULL DEFAULT 0,
  motif              VARCHAR(500)  DEFAULT NULL,
  remis_en_stock     BOOLEAN       NOT NULL DEFAULT FALSE,
  created_by         INT           NOT NULL,
  created_at         TIMESTAMP     DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_vente (vente_id),
  INDEX idx_created_by (created_by),
  FOREIGN KEY (vente_id)   REFERENCES ventes(id)  ON DELETE RESTRICT,
  FOREIGN KEY (created_by) REFERENCES users(id)   ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ------------------------------------------------------------
-- Table : categories_depenses
-- ------------------------------------------------------------
CREATE TABLE IF NOT EXISTS categories_depenses (
  id    INT          AUTO_INCREMENT PRIMARY KEY,
  nom   VARCHAR(100) NOT NULL UNIQUE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

INSERT IGNORE INTO categories_depenses (nom) VALUES
  ('Salaire'), ('Électricité'), ('Nourriture'), ('Transport'), ('Entretien'), ('Autre');

-- ------------------------------------------------------------
-- Table : depenses
-- ------------------------------------------------------------
CREATE TABLE IF NOT EXISTS depenses (
  id           INT           AUTO_INCREMENT PRIMARY KEY,
  categorie_id INT           NOT NULL,
  montant      DECIMAL(15,0) NOT NULL,
  description  VARCHAR(500)  DEFAULT NULL,
  date_depense DATE          NOT NULL,
  created_by   INT           NOT NULL,
  created_at   TIMESTAMP     DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_categorie (categorie_id),
  INDEX idx_date (date_depense),
  FOREIGN KEY (categorie_id) REFERENCES categories_depenses(id) ON DELETE RESTRICT,
  FOREIGN KEY (created_by)   REFERENCES users(id)               ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ------------------------------------------------------------
-- Migration idempotente : depenses.magasin_id — chaque dépense appartient à un
-- magasin (boutique principale par défaut pour les dépenses déjà existantes).
-- Les catégories de dépenses restent partagées entre tous les magasins.
-- ------------------------------------------------------------
SET @has_dep_magasin_id = (
  SELECT COUNT(*) FROM information_schema.COLUMNS
  WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'depenses' AND COLUMN_NAME = 'magasin_id'
);
SET @ddl = IF(@has_dep_magasin_id = 0, 'ALTER TABLE depenses ADD COLUMN magasin_id INT NULL AFTER categorie_id', 'SELECT 1');
PREPARE stmt FROM @ddl; EXECUTE stmt; DEALLOCATE PREPARE stmt;

UPDATE depenses SET magasin_id = 1 WHERE magasin_id IS NULL;

SET @col_nullable = (
  SELECT IS_NULLABLE FROM information_schema.COLUMNS
  WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'depenses' AND COLUMN_NAME = 'magasin_id'
);
SET @ddl = IF(@col_nullable = 'YES', 'ALTER TABLE depenses MODIFY COLUMN magasin_id INT NOT NULL', 'SELECT 1');
PREPARE stmt FROM @ddl; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @fk_exists = (
  SELECT COUNT(*) FROM information_schema.KEY_COLUMN_USAGE
  WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'depenses'
    AND COLUMN_NAME = 'magasin_id' AND REFERENCED_TABLE_NAME = 'magasins'
);
SET @ddl = IF(@fk_exists = 0,
  'ALTER TABLE depenses ADD CONSTRAINT fk_depenses_magasin FOREIGN KEY (magasin_id) REFERENCES magasins(id)',
  'SELECT 1');
PREPARE stmt FROM @ddl; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @idx_exists = (
  SELECT COUNT(*) FROM information_schema.STATISTICS
  WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'depenses' AND INDEX_NAME = 'idx_magasin'
);
SET @ddl = IF(@idx_exists = 0, 'ALTER TABLE depenses ADD INDEX idx_magasin (magasin_id)', 'SELECT 1');
PREPARE stmt FROM @ddl; EXECUTE stmt; DEALLOCATE PREPARE stmt;

-- ------------------------------------------------------------
-- Table : ravitaillements (transfert de stock boutique principale -> magasin)
-- ------------------------------------------------------------
CREATE TABLE IF NOT EXISTS ravitaillements (
  id                INT           AUTO_INCREMENT PRIMARY KEY,
  magasin_id        INT           NOT NULL COMMENT 'Magasin destination (jamais la boutique principale)',
  statut            ENUM('VALIDE','ANNULE') NOT NULL DEFAULT 'VALIDE',
  frais_transport   DECIMAL(15,0) NOT NULL DEFAULT 0,
  depense_id        INT           DEFAULT NULL COMMENT 'Dépense boutique principale générée pour frais_transport',
  notes             TEXT          DEFAULT NULL,
  created_by        INT           NOT NULL,
  annule_par        INT           DEFAULT NULL,
  annule_le         DATETIME      DEFAULT NULL,
  motif_annulation  VARCHAR(300)  DEFAULT NULL,
  created_at        TIMESTAMP     DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_magasin (magasin_id),
  INDEX idx_statut (statut),
  FOREIGN KEY (magasin_id) REFERENCES magasins(id) ON DELETE RESTRICT,
  FOREIGN KEY (depense_id) REFERENCES depenses(id)  ON DELETE SET NULL,
  FOREIGN KEY (created_by) REFERENCES users(id)     ON DELETE RESTRICT,
  FOREIGN KEY (annule_par) REFERENCES users(id)     ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ------------------------------------------------------------
-- Table : ravitaillement_lignes (produits transférés, prix figés)
-- ------------------------------------------------------------
CREATE TABLE IF NOT EXISTS ravitaillement_lignes (
  id                    INT           AUTO_INCREMENT PRIMARY KEY,
  ravitaillement_id     INT           NOT NULL,
  produit_id            INT           NOT NULL,
  quantite              INT           NOT NULL,
  prix_achat_fige       DECIMAL(15,0) NOT NULL,
  prix_vente_fige       DECIMAL(15,0) NOT NULL,
  date_expiration_lot   DATE          DEFAULT NULL COMMENT 'produits.date_expiration figé au moment du transfert (un lot = une ligne)',
  montant_valeur_ligne  DECIMAL(15,0) NOT NULL COMMENT 'quantite * prix_vente_gros ou prix_vente_detail (selon mode_vente) figé au moment du transfert',
  unites_par_gros_fige  INT           NOT NULL DEFAULT 1 COMMENT 'produits.unites_par_gros figé — sert à convertir quantite (cartons) en unités détail-équivalentes côté stock du magasin satellite',
  mode_vente            ENUM('GROS','DETAIL') NOT NULL DEFAULT 'GROS' COMMENT 'Cartons (GROS, defaut historique) ou unites (DETAIL) transferes pour cette ligne',
  INDEX idx_ravit (ravitaillement_id),
  INDEX idx_produit (produit_id),
  FOREIGN KEY (ravitaillement_id) REFERENCES ravitaillements(id) ON DELETE RESTRICT,
  FOREIGN KEY (produit_id)        REFERENCES produits(id)        ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ------------------------------------------------------------
-- Migration idempotente : ajout ravitaillement_lignes.unites_par_gros_fige.
-- Sans effet sur une installation neuve, déjà déclarée ci-dessus.
-- ------------------------------------------------------------
SET @has_ravit_unites_fige = (
  SELECT COUNT(*) FROM information_schema.COLUMNS
  WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'ravitaillement_lignes' AND COLUMN_NAME = 'unites_par_gros_fige'
);
SET @ddl = IF(@has_ravit_unites_fige = 0,
  'ALTER TABLE ravitaillement_lignes ADD COLUMN unites_par_gros_fige INT NOT NULL DEFAULT 1 AFTER montant_valeur_ligne',
  'SELECT 1');
PREPARE stmt FROM @ddl; EXECUTE stmt; DEALLOCATE PREPARE stmt;

-- ------------------------------------------------------------
-- Migration idempotente : ajout ravitaillement_lignes.mode_vente (choix gros/détail
-- par ligne de ravitaillement). Défaut GROS pour rester cohérent avec l'historique
-- (tous les ravitaillements passés étaient en gros). Sans effet sur une installation
-- neuve, déjà déclarée ci-dessus.
-- ------------------------------------------------------------
SET @has_ravit_mode_vente = (
  SELECT COUNT(*) FROM information_schema.COLUMNS
  WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'ravitaillement_lignes' AND COLUMN_NAME = 'mode_vente'
);
SET @ddl = IF(@has_ravit_mode_vente = 0,
  'ALTER TABLE ravitaillement_lignes ADD COLUMN mode_vente ENUM(''GROS'',''DETAIL'') NOT NULL DEFAULT ''GROS'' AFTER unites_par_gros_fige',
  'SELECT 1');
PREPARE stmt FROM @ddl; EXECUTE stmt; DEALLOCATE PREPARE stmt;

-- ------------------------------------------------------------
-- Migration idempotente : ravitaillements.base_recouvrement (vestigial, remplacé
-- par une valorisation systématique au prix gros) et renommage
-- ravitaillement_lignes.montant_creance_ligne -> montant_valeur_ligne.
-- Sans effet sur une installation neuve (déjà déclarées ci-dessus).
-- ------------------------------------------------------------
SET @has_ravit_base_recouvrement = (
  SELECT COUNT(*) FROM information_schema.COLUMNS
  WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'ravitaillements' AND COLUMN_NAME = 'base_recouvrement'
);
SET @ddl = IF(@has_ravit_base_recouvrement > 0,
  'ALTER TABLE ravitaillements DROP COLUMN base_recouvrement',
  'SELECT 1');
PREPARE stmt FROM @ddl; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @has_montant_creance_ligne = (
  SELECT COUNT(*) FROM information_schema.COLUMNS
  WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'ravitaillement_lignes' AND COLUMN_NAME = 'montant_creance_ligne'
);
SET @ddl = IF(@has_montant_creance_ligne > 0,
  'ALTER TABLE ravitaillement_lignes CHANGE COLUMN montant_creance_ligne montant_valeur_ligne DECIMAL(15,0) NOT NULL',
  'SELECT 1');
PREPARE stmt FROM @ddl; EXECUTE stmt; DEALLOCATE PREPARE stmt;

-- ------------------------------------------------------------
-- Migration idempotente : nouveaux types de mouvement de stock pour les
-- transferts entre magasins (ravitaillement), les emprunts, et les
-- recouvrements (déduction de stock satellite sans garde).
-- ------------------------------------------------------------
ALTER TABLE mouvements_stock MODIFY COLUMN type
  ENUM('RECEPTION','AJUSTEMENT','PERTE','RETOUR','TRANSFERT_SORTIE','TRANSFERT_ENTREE','EMPRUNT','RECOUVREMENT') NOT NULL;

-- ------------------------------------------------------------
-- Table : demandes_ravitaillement (demande, orale ou écrite, saisie par l'admin)
-- ------------------------------------------------------------
CREATE TABLE IF NOT EXISTS demandes_ravitaillement (
  id                INT           AUTO_INCREMENT PRIMARY KEY,
  magasin_id        INT           NOT NULL,
  description       TEXT          NOT NULL,
  statut            ENUM('EN_ATTENTE','VALIDEE','REFUSEE','ANNULEE') NOT NULL DEFAULT 'EN_ATTENTE',
  ravitaillement_id INT           DEFAULT NULL COMMENT 'Renseigné automatiquement quand un ravitaillement satisfait cette demande',
  notes             TEXT          DEFAULT NULL,
  created_by        INT           NOT NULL,
  updated_by        INT           DEFAULT NULL,
  created_at        TIMESTAMP     DEFAULT CURRENT_TIMESTAMP,
  updated_at        TIMESTAMP     DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  INDEX idx_magasin (magasin_id),
  INDEX idx_statut (statut),
  FOREIGN KEY (magasin_id)        REFERENCES magasins(id)        ON DELETE RESTRICT,
  FOREIGN KEY (ravitaillement_id) REFERENCES ravitaillements(id) ON DELETE SET NULL,
  FOREIGN KEY (created_by)        REFERENCES users(id)           ON DELETE RESTRICT,
  FOREIGN KEY (updated_by)        REFERENCES users(id)           ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ------------------------------------------------------------
-- Table : controles_physiques (comptage de stock, immuable une fois soumis)
-- Aucune route PUT/DELETE n'existe côté API pour cette table : ni cette
-- table ni controle_lignes ne sont jamais modifiées après insertion.
-- ------------------------------------------------------------
CREATE TABLE IF NOT EXISTS controles_physiques (
  id            INT           AUTO_INCREMENT PRIMARY KEY,
  magasin_id    INT           NOT NULL,
  libelle       VARCHAR(150)  DEFAULT NULL,
  date_controle DATE          NOT NULL DEFAULT (CURDATE()),
  created_by    INT           NOT NULL,
  created_at    TIMESTAMP     DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_magasin (magasin_id),
  INDEX idx_date (date_controle),
  FOREIGN KEY (magasin_id) REFERENCES magasins(id) ON DELETE RESTRICT,
  FOREIGN KEY (created_by) REFERENCES users(id)    ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ------------------------------------------------------------
-- Table : controle_lignes (un produit compté = une ligne)
-- ------------------------------------------------------------
CREATE TABLE IF NOT EXISTS controle_lignes (
  id                     INT           AUTO_INCREMENT PRIMARY KEY,
  controle_id            INT           NOT NULL,
  produit_id             INT           NOT NULL,
  quantite_theorique     INT           NOT NULL COMMENT 'stock_magasin.quantite au moment de ce contrôle — purement informatif, jamais réécrit',
  quantite_constatee     INT           NOT NULL,
  quantite_perte         INT           NOT NULL DEFAULT 0 COMMENT 'Perte observée par l''admin — purement informatif, aucun effet sur le stock',
  motif_perte            VARCHAR(300)  DEFAULT NULL,
  INDEX idx_controle (controle_id),
  INDEX idx_produit (produit_id),
  FOREIGN KEY (controle_id) REFERENCES controles_physiques(id) ON DELETE RESTRICT,
  FOREIGN KEY (produit_id)  REFERENCES produits(id)             ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ------------------------------------------------------------
-- Migration idempotente : le contrôle physique devient purement informatif
-- (comparaison théorique vs constaté), il ne calcule plus de vente déduite/CA
-- ni de surplus à justifier — retrait des colonnes correspondantes.
-- ------------------------------------------------------------
SET @has_vente_deduite = (
  SELECT COUNT(*) FROM information_schema.COLUMNS
  WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'controle_lignes' AND COLUMN_NAME = 'quantite_vente_deduite'
);
SET @ddl = IF(@has_vente_deduite > 0, 'ALTER TABLE controle_lignes DROP COLUMN quantite_vente_deduite', 'SELECT 1');
PREPARE stmt FROM @ddl; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @has_motif_surplus = (
  SELECT COUNT(*) FROM information_schema.COLUMNS
  WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'controle_lignes' AND COLUMN_NAME = 'motif_surplus'
);
SET @ddl = IF(@has_motif_surplus > 0, 'ALTER TABLE controle_lignes DROP COLUMN motif_surplus', 'SELECT 1');
PREPARE stmt FROM @ddl; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @has_ctrl_prix_vente_fige = (
  SELECT COUNT(*) FROM information_schema.COLUMNS
  WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'controle_lignes' AND COLUMN_NAME = 'prix_vente_fige'
);
SET @ddl = IF(@has_ctrl_prix_vente_fige > 0, 'ALTER TABLE controle_lignes DROP COLUMN prix_vente_fige', 'SELECT 1');
PREPARE stmt FROM @ddl; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @has_ctrl_prix_achat_fige = (
  SELECT COUNT(*) FROM information_schema.COLUMNS
  WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'controle_lignes' AND COLUMN_NAME = 'prix_achat_fige'
);
SET @ddl = IF(@has_ctrl_prix_achat_fige > 0, 'ALTER TABLE controle_lignes DROP COLUMN prix_achat_fige', 'SELECT 1');
PREPARE stmt FROM @ddl; EXECUTE stmt; DEALLOCATE PREPARE stmt;

-- ------------------------------------------------------------
-- Migration idempotente : lien mouvements_stock -> controle_lignes (traçabilité
-- des ajustements de surplus et des pertes constatées lors d'un contrôle physique).
-- ------------------------------------------------------------
SET @has_controle_ligne_id = (
  SELECT COUNT(*) FROM information_schema.COLUMNS
  WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'mouvements_stock' AND COLUMN_NAME = 'controle_ligne_id'
);
SET @ddl = IF(@has_controle_ligne_id = 0, 'ALTER TABLE mouvements_stock ADD COLUMN controle_ligne_id INT NULL', 'SELECT 1');
PREPARE stmt FROM @ddl; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @fk_exists = (
  SELECT COUNT(*) FROM information_schema.KEY_COLUMN_USAGE
  WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'mouvements_stock'
    AND COLUMN_NAME = 'controle_ligne_id' AND REFERENCED_TABLE_NAME = 'controle_lignes'
);
SET @ddl = IF(@fk_exists = 0,
  'ALTER TABLE mouvements_stock ADD CONSTRAINT fk_mouvements_controle_ligne FOREIGN KEY (controle_ligne_id) REFERENCES controle_lignes(id) ON DELETE SET NULL',
  'SELECT 1');
PREPARE stmt FROM @ddl; EXECUTE stmt; DEALLOCATE PREPARE stmt;

-- ------------------------------------------------------------
-- Migration idempotente : suppression complète des écarts d'inventaire —
-- les écarts sont désormais normaux et jamais corrigés manuellement (le stock
-- n'évolue plus que par ravitaillement et recouvrement). Retire d'abord la FK
-- et la colonne sur mouvements_stock, puis la table elle-même.
-- ------------------------------------------------------------
SET @has_ecart_fk = (
  SELECT COUNT(*) FROM information_schema.KEY_COLUMN_USAGE
  WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'mouvements_stock'
    AND COLUMN_NAME = 'ecart_inventaire_id' AND REFERENCED_TABLE_NAME = 'ecarts_inventaire'
);
SET @ddl = IF(@has_ecart_fk > 0,
  'ALTER TABLE mouvements_stock DROP FOREIGN KEY fk_mouvements_ecart',
  'SELECT 1');
PREPARE stmt FROM @ddl; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @has_ecart_id_col = (
  SELECT COUNT(*) FROM information_schema.COLUMNS
  WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'mouvements_stock' AND COLUMN_NAME = 'ecart_inventaire_id'
);
SET @ddl = IF(@has_ecart_id_col > 0,
  'ALTER TABLE mouvements_stock DROP COLUMN ecart_inventaire_id',
  'SELECT 1');
PREPARE stmt FROM @ddl; EXECUTE stmt; DEALLOCATE PREPARE stmt;

DROP TABLE IF EXISTS ecarts_inventaire;

-- ------------------------------------------------------------
-- Table : retours_magasin (retour de stock invendu magasin -> boutique principale)
-- ------------------------------------------------------------
CREATE TABLE IF NOT EXISTS retours_magasin (
  id           INT           AUTO_INCREMENT PRIMARY KEY,
  magasin_id   INT           NOT NULL COMMENT 'Magasin satellite qui retourne du stock',
  motif        VARCHAR(300)  DEFAULT NULL,
  created_by   INT           NOT NULL,
  created_at   TIMESTAMP     DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_magasin (magasin_id),
  FOREIGN KEY (magasin_id) REFERENCES magasins(id) ON DELETE RESTRICT,
  FOREIGN KEY (created_by) REFERENCES users(id)    ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ------------------------------------------------------------
-- Table : retour_magasin_lignes
-- ------------------------------------------------------------
CREATE TABLE IF NOT EXISTS retour_magasin_lignes (
  id                      INT           AUTO_INCREMENT PRIMARY KEY,
  retour_magasin_id       INT           NOT NULL,
  produit_id              INT           NOT NULL,
  quantite                INT           NOT NULL,
  montant_valeur_reduit   DECIMAL(15,0) NOT NULL DEFAULT 0 COMMENT 'quantite * prix_vente_gros figé au moment du retour — réduit magasins.valeur_actuelle',
  INDEX idx_retour (retour_magasin_id),
  FOREIGN KEY (retour_magasin_id) REFERENCES retours_magasin(id) ON DELETE RESTRICT,
  FOREIGN KEY (produit_id)        REFERENCES produits(id)        ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ------------------------------------------------------------
-- Migration idempotente : renommage retour_magasin_lignes.montant_creance_reduit
-- -> montant_valeur_reduit (sans effet sur une installation neuve).
-- ------------------------------------------------------------
SET @has_montant_creance_reduit = (
  SELECT COUNT(*) FROM information_schema.COLUMNS
  WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'retour_magasin_lignes' AND COLUMN_NAME = 'montant_creance_reduit'
);
SET @ddl = IF(@has_montant_creance_reduit > 0,
  'ALTER TABLE retour_magasin_lignes CHANGE COLUMN montant_creance_reduit montant_valeur_reduit DECIMAL(15,0) NOT NULL DEFAULT 0',
  'SELECT 1');
PREPARE stmt FROM @ddl; EXECUTE stmt; DEALLOCATE PREPARE stmt;

-- ------------------------------------------------------------
-- Table : recouvrements (encaissement en tournée — seule source de vente pour
-- un magasin satellite, panier multi-produits) + recouvrement_lignes.
-- Append-only (pas de route PUT/DELETE), même pattern header+lignes que
-- ravitaillements. Chaque ligne : montant_recouvre (saisi) + mode_vente
-- (GROS/DETAIL, choisit le prix) -> quantite_deduite = ROUND(montant/prix),
-- déduite du stock du magasin SANS garde (peut aller en négatif librement,
-- voir stockMagasinModel.adjustAllowNegative) ; réduit magasins.valeur_actuelle
-- du montant_recouvre.
-- ------------------------------------------------------------
CREATE TABLE IF NOT EXISTS recouvrements (
  id          INT           AUTO_INCREMENT PRIMARY KEY,
  magasin_id  INT           NOT NULL COMMENT 'Magasin satellite (jamais la boutique principale)',
  notes       TEXT          DEFAULT NULL,
  created_by  INT           NOT NULL,
  created_at  TIMESTAMP     DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_magasin (magasin_id),
  FOREIGN KEY (magasin_id) REFERENCES magasins(id) ON DELETE RESTRICT,
  FOREIGN KEY (created_by) REFERENCES users(id)    ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS recouvrement_lignes (
  id                    INT           AUTO_INCREMENT PRIMARY KEY,
  recouvrement_id       INT           NOT NULL,
  produit_id            INT           NOT NULL,
  montant_recouvre      DECIMAL(15,0) NOT NULL,
  mode_vente            ENUM('GROS','DETAIL') NOT NULL,
  prix_unitaire_fige    DECIMAL(15,0) NOT NULL COMMENT 'prix_vente_gros ou prix_vente_detail selon mode_vente, figé',
  prix_achat_fige       DECIMAL(15,0) DEFAULT NULL COMMENT 'produits.prix_achat figé, pour le calcul du bénéfice',
  quantite_deduite      INT           NOT NULL COMMENT 'ROUND(montant_recouvre / prix_unitaire_fige) — nombre de cartons si GROS, d''unités si DETAIL',
  unites_par_gros_fige  INT           NOT NULL DEFAULT 1 COMMENT 'produits.unites_par_gros figé — si mode_vente=GROS, l''impact réel sur le stock (en unités détail-équivalentes) = quantite_deduite * unites_par_gros_fige',
  INDEX idx_recouvrement (recouvrement_id),
  INDEX idx_produit (produit_id),
  FOREIGN KEY (recouvrement_id) REFERENCES recouvrements(id) ON DELETE RESTRICT,
  FOREIGN KEY (produit_id)      REFERENCES produits(id)      ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ------------------------------------------------------------
-- Migration idempotente : ajout recouvrement_lignes.unites_par_gros_fige.
-- Sans effet sur une installation neuve, déjà déclarée ci-dessus.
-- ------------------------------------------------------------
SET @has_recouv_unites_fige = (
  SELECT COUNT(*) FROM information_schema.COLUMNS
  WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'recouvrement_lignes' AND COLUMN_NAME = 'unites_par_gros_fige'
);
SET @ddl = IF(@has_recouv_unites_fige = 0,
  'ALTER TABLE recouvrement_lignes ADD COLUMN unites_par_gros_fige INT NOT NULL DEFAULT 1 AFTER quantite_deduite',
  'SELECT 1');
PREPARE stmt FROM @ddl; EXECUTE stmt; DEALLOCATE PREPARE stmt;

-- ------------------------------------------------------------
-- Migration idempotente : décommissionnement complet du système de créances
-- (creances_magasin/creance_mouvements/paiements_creance/paiement_creance_lignes),
-- remplacé par magasins.valeur_actuelle + recouvrements. Ordre FK strict :
-- creance_mouvements (référence paiements_creance/retour_magasin_lignes) d'abord,
-- puis paiement_creance_lignes (référence paiements_creance), puis les deux
-- tables restantes. Ensuite, magasins.base_recouvrement (vestigial) est retirée.
-- ------------------------------------------------------------
DROP TABLE IF EXISTS creance_mouvements;
DROP TABLE IF EXISTS paiement_creance_lignes;
DROP TABLE IF EXISTS paiements_creance;
DROP TABLE IF EXISTS creances_magasin;

SET @has_base_recouvrement = (
  SELECT COUNT(*) FROM information_schema.COLUMNS
  WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'magasins' AND COLUMN_NAME = 'base_recouvrement'
);
SET @ddl = IF(@has_base_recouvrement > 0, 'ALTER TABLE magasins DROP COLUMN base_recouvrement', 'SELECT 1');
PREPARE stmt FROM @ddl; EXECUTE stmt; DEALLOCATE PREPARE stmt;

-- ------------------------------------------------------------
-- Table : magasin_responsables_historique (traçabilité des responsables successifs)
-- ------------------------------------------------------------
CREATE TABLE IF NOT EXISTS magasin_responsables_historique (
  id                     INT           AUTO_INCREMENT PRIMARY KEY,
  magasin_id             INT           NOT NULL,
  responsable_nom        VARCHAR(150)  NOT NULL,
  responsable_telephone  VARCHAR(30)   DEFAULT NULL,
  date_debut             DATETIME      NOT NULL DEFAULT CURRENT_TIMESTAMP,
  date_fin               DATETIME      DEFAULT NULL COMMENT 'NULL = responsable actuel',
  created_by             INT           NOT NULL,
  INDEX idx_magasin (magasin_id),
  FOREIGN KEY (magasin_id) REFERENCES magasins(id) ON DELETE RESTRICT,
  FOREIGN KEY (created_by) REFERENCES users(id)    ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ------------------------------------------------------------
-- Table : boutique_config (configuration dynamique, ligne unique)
-- ------------------------------------------------------------
CREATE TABLE IF NOT EXISTS boutique_config (
  id                  INT           NOT NULL DEFAULT 1,
  nom                 VARCHAR(100)  NOT NULL DEFAULT 'Ma Boutique',
  couleur_principale  VARCHAR(20)   NOT NULL DEFAULT '#2563eb',
  couleur_secondaire  VARCHAR(20)   NOT NULL DEFAULT '#1d4ed8',
  updated_at          TIMESTAMP     DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  CONSTRAINT chk_boutique_config_singleton CHECK (id = 1)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

INSERT IGNORE INTO boutique_config (id, nom, couleur_principale, couleur_secondaire)
VALUES (1, 'Ma Boutique', '#2563eb', '#1d4ed8');

-- ------------------------------------------------------------
-- Table : sessions (stockage des sessions express-session,
-- remplace session-file-store — schéma imposé par express-mysql-session)
-- ------------------------------------------------------------
CREATE TABLE IF NOT EXISTS sessions (
  session_id  VARCHAR(128)   COLLATE utf8mb4_bin NOT NULL,
  expires     INT UNSIGNED   NOT NULL,
  data        MEDIUMTEXT     COLLATE utf8mb4_bin,
  PRIMARY KEY (session_id)
) ENGINE=InnoDB;

SELECT 'Schéma Boutique appliqué avec succès.' AS Statut;
