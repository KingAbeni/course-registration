const pool = require('./db');

// Thrown inside inTransaction to undo everything and answer the request with this
class Refusal extends Error {
  constructor(status, body) {
    super(body.error);
    this.status = status;
    this.body = body;
  }
}

// Runs work(client) as one transaction. If it throws, nothing it did is kept.
// Every query inside has to use the client it is given, not the pool.
const inTransaction = async (work) => {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const result = await work(client);
    await client.query('COMMIT');
    return result;
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
};

module.exports = { inTransaction, Refusal };
