/**
 * seed.js — Initialise le compte admin par défaut
 * username: admin / password: admin123
 *
 * Usage: node database/seed.js
 */

const mysql   = require('mysql2/promise');
const bcrypt  = require('bcryptjs');
const path    = require('path');
require('dotenv').config({ path: path.join(__dirname, '../backend/.env') });

async function seed() {
  const conn = await mysql.createConnection({
    host:     process.env.DB_HOST     || 'localhost',
    port:     process.env.DB_PORT     || 3306,
    user:     process.env.DB_USER     || 'root',
    password: process.env.DB_PASSWORD || '',
    database: process.env.DB_NAME     || 'pharmacie',
  });

  console.log('Connexion MySQL établie.');

  const hash = await bcrypt.hash('admin123', 10);

  // Upsert : insère ou ignore si username existe déjà
  const [result] = await conn.execute(
    `INSERT INTO users (username, password, role)
     VALUES (?, ?, 'ADMIN')
     ON DUPLICATE KEY UPDATE role = 'ADMIN'`,
    ['admin', hash]
  );

  if (result.affectedRows > 0) {
    console.log('Compte admin créé : username=admin / password=admin123');
  } else {
    console.log('Compte admin déjà existant — rôle mis à jour en ADMIN.');
  }

  // Données de démonstration (médicaments)
  const medicaments = [
    ['Doliprane 1000mg', 'Antidouleur',    2.50,  150, '2026-12-31'],
    ['Amoxicilline 500mg','Antibiotique',  8.90,   45, '2025-09-15'],
    ['Ibuprofène 400mg',  'Anti-inflammatoire', 3.20, 80, '2026-06-30'],
    ['Loratadine 10mg',   'Antihistaminique',   5.60, 30, '2025-11-20'],
    ['Metformine 850mg',  'Antidiabétique',     4.10,  8, '2026-03-01'],
    ['Oméprazole 20mg',   'Gastro-entérologie', 6.75, 60, '2026-08-15'],
    ['Paracétamol 500mg', 'Antidouleur',    1.80, 200, '2027-01-01'],
    ['Aspirine 100mg',    'Antidouleur',    2.20,   5, '2025-07-01'],
    ['Vitamine C 1000mg', 'Vitamines',      3.90,  90, '2026-10-30'],
    ['Smecta',            'Gastro-entérologie', 4.50, 0, '2026-05-20'],
  ];

  for (const [nom, categorie, prix, stock, date_expiration] of medicaments) {
    await conn.execute(
      `INSERT IGNORE INTO medicaments (nom, categorie, prix, stock, date_expiration)
       VALUES (?, ?, ?, ?, ?)`,
      [nom, categorie, prix, stock, date_expiration]
    );
  }

  console.log('Données de démonstration insérées (médicaments).');
  await conn.end();
  console.log('Terminé.');
}

seed().catch(err => {
  console.error('Erreur seed:', err.message);
  process.exit(1);
});
