/**
 * userModel.js — Requêtes SQL pour la table users
 */

const db = require('./db');

exports.findByUsername = async (username) => {
  const [rows] = await db.execute(
    'SELECT * FROM users WHERE username = ? LIMIT 1',
    [username]
  );
  return rows[0] || null;
};

exports.findById = async (id) => {
  const [rows] = await db.execute(
    'SELECT id, username, role, created_at FROM users WHERE id = ? LIMIT 1',
    [id]
  );
  return rows[0] || null;
};

exports.getAll = async () => {
  const [rows] = await db.execute(
    'SELECT id, username, role, created_at FROM users ORDER BY created_at DESC'
  );
  return rows;
};

exports.create = async ({ username, password, role }) => {
  const [result] = await db.execute(
    'INSERT INTO users (username, password, role) VALUES (?, ?, ?)',
    [username, password, role || 'EMPLOYE']
  );
  return result.insertId;
};

exports.update = async (id, { username, role, password }) => {
  if (password) {
    const [result] = await db.execute(
      'UPDATE users SET username = ?, role = ?, password = ? WHERE id = ?',
      [username, role, password, id]
    );
    return result.affectedRows;
  }
  const [result] = await db.execute(
    'UPDATE users SET username = ?, role = ? WHERE id = ?',
    [username, role, id]
  );
  return result.affectedRows;
};

exports.remove = async (id) => {
  const [result] = await db.execute('DELETE FROM users WHERE id = ?', [id]);
  return result.affectedRows;
};

exports.countAdmins = async () => {
  const [[{ count }]] = await db.execute(
    "SELECT COUNT(*) AS count FROM users WHERE role = 'ADMIN'"
  );
  return count;
};
