const { body, query } = require('express-validator');

// The largest numbers the database columns can hold
const MAX_ID       = 2147483647; // INTEGER
const MAX_SMALLINT = 32767;      // SMALLINT

const SEMESTERS = ['Fall', 'Spring', 'Summer'];

// ── Fields used by more than one route ────────────────────────────────────────

// Required text that has to fit its column
const text = (field, label, max) =>
  body(field).trim()
    .notEmpty().withMessage(`${label} required`)
    .isLength({ max }).withMessage(`${label} can be at most ${max} characters`);

const email = () =>
  body('email').isEmail().withMessage('Valid email required').normalizeEmail();

const newPassword = () =>
  body('password', 'Password must be at least 6 characters').isString().bail().isLength({ min: 6 });

const id = (field, message) =>
  body(field).isInt({ min: 1, max: MAX_ID }).withMessage(message);

// Optional filter in the address, such as ?departmentId=3
const idFilter = (field, message) =>
  query(field).optional({ values: 'falsy' }).isInt({ min: 1, max: MAX_ID }).withMessage(message);

// ── Whole-request checks ──────────────────────────────────────────────────────

// For router.param(): stops ids that can't exist, such as /courses/abc
const checkIdParam = (req, res, next, value) => {
  if (!/^\d+$/.test(value) || Number(value) < 1 || Number(value) > MAX_ID)
    return res.status(400).json({ error: 'Invalid id' });
  next();
};

// Every endpoint takes single values. A list, a nested object or text that isn't valid
// (half a character, or NUL, which Postgres can't store) would fail later as a server error.
const isUsable = (value) => {
  if (value && typeof value === 'object') return false;
  const written = String(value);
  return written.isWellFormed() && !written.includes('\0');
};

const singleValuesOnly = (req, res, next) => {
  const bad = [...Object.entries(req.query), ...Object.entries(req.body || {})]
    .find(([, value]) => !isUsable(value));
  if (bad) return res.status(400).json({ error: `Invalid value for ${bad[0]}` });
  next();
};

module.exports = {
  MAX_ID, MAX_SMALLINT, SEMESTERS,
  text, email, newPassword, id, idFilter,
  checkIdParam, singleValuesOnly,
};
