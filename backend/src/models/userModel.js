const pool = require('../config/db');

const findByEmail = async (email) => {
  const { rows } = await pool.query(
    'SELECT * FROM users WHERE email = $1 AND is_active = TRUE',
    [email]
  );
  return rows[0] || null;
};

const findById = async (id) => {
  const { rows } = await pool.query(
    `SELECT id, name, email, role, department_id, is_active, created_at
     FROM users WHERE id = $1`,
    [id]
  );
  return rows[0] || null;
};

// The active account a sign-in token belongs to. A password reset raises
// token_version, so tokens issued before it no longer match.
const findSignedIn = async (id, tokenVersion) => {
  const { rows } = await pool.query(
    `SELECT id, name, email, role, department_id, is_active, created_at
     FROM users WHERE id = $1 AND is_active = TRUE AND token_version = $2`,
    [id, tokenVersion]
  );
  return rows[0] || null;
};

const create = async ({ name, email, password, role, departmentId }) => {
  const { rows } = await pool.query(
    `INSERT INTO users (name, email, password, role, department_id)
     VALUES ($1, $2, $3, $4, $5)
     RETURNING id, name, email, role, department_id, created_at`,
    [name, email, password, role, departmentId || null]
  );
  return rows[0];
};

// Makes other transactions that lock this user wait until this one ends
const lock = async (id, client) => {
  await client.query('SELECT 1 FROM users WHERE id = $1 FOR NO KEY UPDATE', [id]);
};

module.exports = { findByEmail, findById, findSignedIn, create, lock };
