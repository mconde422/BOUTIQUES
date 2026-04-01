-- Migration v3 : Table emprunts
-- Exécuter après migration_v2.sql

CREATE TABLE IF NOT EXISTS emprunts (
  id               INT AUTO_INCREMENT PRIMARY KEY,
  employee_id      INT            NOT NULL,
  montant          DECIMAL(15,0)  NOT NULL,
  motif            VARCHAR(500),
  statut           ENUM('DEMANDE','APPROUVE','REFUSE','REMBOURSE','PARTIEL') DEFAULT 'DEMANDE',
  date_demande     DATETIME       DEFAULT CURRENT_TIMESTAMP,
  date_validation  DATETIME,
  validated_by     INT,
  montant_rembourse DECIMAL(15,0) DEFAULT 0,
  notes_admin      VARCHAR(500),
  FOREIGN KEY (employee_id) REFERENCES users(id) ON DELETE CASCADE,
  FOREIGN KEY (validated_by) REFERENCES users(id) ON DELETE SET NULL
);
