const pool = require('../config/db');

const create = async (userId, token, expiresAt) => {
  await pool.query(
    'INSERT INTO password_resets (user_id, token, expires_at) VALUES ($1, $2, $3)',
    [userId, token, expiresAt]
  );
};

const findByToken = async (token) => {
  const { rows } = await pool.query(
    `SELECT * FROM password_resets
     WHERE token = $1 AND used = FALSE AND expires_at > NOW()`,
    [token]
  );
  return rows[0] || null;
};

const markUsed = async (id) => {
  await pool.query('UPDATE password_resets SET used = TRUE WHERE id = $1', [id]);
};

module.exports = { create, findByToken, markUsed };
