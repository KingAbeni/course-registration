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

// Sets the new password, ends every open session and uses up all of the user's reset
// links. It is one statement, so either all of it happens or none of it, and a link
// sent twice at once only works once. Returns false if the link is no longer valid.
const resetPassword = async (token, hashedPassword) => {
  const { rowCount } = await pool.query(
    `WITH links AS (
       UPDATE password_resets
       SET used = TRUE
       WHERE used = FALSE
         AND user_id = (SELECT user_id FROM password_resets
                        WHERE token = $1 AND used = FALSE AND expires_at > NOW())
       RETURNING user_id, token
     )
     UPDATE users
     SET password = $2, token_version = token_version + 1
     WHERE id = (SELECT user_id FROM links WHERE token = $1)`,
    [token, hashedPassword]
  );
  return rowCount > 0;
};

module.exports = { create, findByToken, resetPassword };
