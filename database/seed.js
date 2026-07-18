const path = require('path');

const fromBackend = (name) =>
  require(path.join(__dirname, '../backend/node_modules', name));

fromBackend('dotenv').config({
  path: path.join(__dirname, '../backend/.env')
});

const mysql = fromBackend('mysql2/promise');
const bcrypt = fromBackend('bcryptjs');

async function seed() {
  const conn = await mysql.createConnection({
    host: process.env.DB_HOST || 'localhost',
    port: process.env.DB_PORT || 3306,
    user: process.env.DB_USER || 'root',
    password: process.env.DB_PASSWORD || '',
    database: process.env.DB_NAME || 'boutique',
  });

  console.log('Connexion MySQL établie.');

  const hash = await bcrypt.hash('admin224', 12);

  await conn.execute(
    `INSERT INTO users (username, password, role)
     VALUES (?, ?, 'ADMIN')
     ON DUPLICATE KEY UPDATE
     password = VALUES(password),
     role = 'ADMIN'`,
    ['admin', hash]
  );

  console.log('Compte administrateur créé/mis à jour :');
  console.log('Username : admin');
  console.log('Password : admin224');

  await conn.end();
  console.log('Terminé.');
}

seed().catch(err => {
  console.error('Erreur seed:', err.message);
  process.exit(1);
});