/**
 * connexionModel.js — Historique de connexion des utilisateurs
 */

const db = require('./db');

exports.log = async ({ user_id, ip_address, user_agent }) => {
  const [result] = await db.execute(
    'INSERT INTO connexions (user_id, ip_address, user_agent) VALUES (?, ?, ?)',
    [user_id, ip_address || null, user_agent ? user_agent.slice(0, 500) : null]
  );
  return result.insertId;
};

exports.getByUser = async (user_id, limit = 20) => {
  const safeLimit = parseInt(limit) || 20;
  const [rows] = await db.execute(
    `SELECT id, ip_address, user_agent, created_at
     FROM connexions
     WHERE user_id = ?
     ORDER BY created_at DESC
     LIMIT ${safeLimit}`,
    [user_id]
  );
  return rows;
};

exports.getLastByUser = async (user_id) => {
  const [rows] = await db.execute(
    `SELECT created_at, ip_address FROM connexions
     WHERE user_id = ? ORDER BY created_at DESC LIMIT 1`,
    [user_id]
  );
  return rows[0] || null;
};

exports.countByUser = async (user_id) => {
  const [[{ count }]] = await db.execute(
    'SELECT COUNT(*) AS count FROM connexions WHERE user_id = ?',
    [user_id]
  );
  return count;
};
