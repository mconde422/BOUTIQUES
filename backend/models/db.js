/**
 * db.js — Pool de connexions MySQL
 */

const mysql = require('mysql2/promise');
require('dotenv').config();

const pool = mysql.createPool({
  host:             process.env.DB_HOST     || 'localhost',
  port:             parseInt(process.env.DB_PORT) || 3306,
  user:             process.env.DB_USER     || 'root',
  password:         process.env.DB_PASSWORD || '',
  database:         process.env.DB_NAME     || 'pharmacie',
  waitForConnections: true,
  connectionLimit:  10,
  queueLimit:       0,
  timezone:         '+00:00',
  charset:          'utf8mb4',
});

// Vérification de connexion au démarrage
pool.getConnection()
  .then(conn => {
    console.log('MySQL connecté avec succès.');
    conn.release();
  })
  .catch(err => {
    console.error('Erreur connexion MySQL:', err.message);
    console.error('Vérifiez vos paramètres dans backend/.env');
    process.exit(1);
  });

module.exports = pool;
