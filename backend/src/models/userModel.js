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

const create = async ({ name, email, password, role, departmentId }) => {
  const { rows } = await pool.query(
    `INSERT INTO users (name, email, password, role, department_id)
     VALUES ($1, $2, $3, $4, $5)
     RETURNING id, name, email, role, department_id, created_at`,
    [name, email, password, role, departmentId || null]
  );
  return rows[0];
};

const updatePassword = async (id, password) => {
  await pool.query('UPDATE users SET password = $1 WHERE id = $2', [password, id]);
};

module.exports = { findByEmail, findById, create, updatePassword };
