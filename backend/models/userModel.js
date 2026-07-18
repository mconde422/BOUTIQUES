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
  const conn = await db.getConnection();
  try {
    await conn.beginTransaction();
    // Purge explicite de l'historique de connexion (donnée d'audit, pas financière) :
    // les suppressions en cascade se gèrent ici en code, jamais via ON DELETE CASCADE en SQL.
    await conn.execute('DELETE FROM connexions WHERE user_id = ?', [id]);
    const [result] = await conn.execute('DELETE FROM users WHERE id = ?', [id]);
    await conn.commit();
    return result.affectedRows;
  } catch (err) {
    await conn.rollback();
    if (err.code === 'ER_ROW_IS_REFERENCED_2' || err.code === 'ER_ROW_IS_REFERENCED') {
      const domainErr = new Error(
        'Impossible de supprimer cet utilisateur : des ventes, achats, dépenses ou emprunts lui sont encore rattachés.'
      );
      domainErr.code = 'CONFLICT';
      throw domainErr;
    }
    throw err;
  } finally {
    conn.release();
  }
};

exports.countAdmins = async () => {
  const [[{ count }]] = await db.execute(
    "SELECT COUNT(*) AS count FROM users WHERE role = 'ADMIN'"
  );
  return count;
};
