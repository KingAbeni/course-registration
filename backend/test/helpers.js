// Set-up and clean-up shared by the test suites. Each run has its own tag, which
// goes in every email, department and faculty name it creates.
const bcrypt = require('bcryptjs');
const pool = require('../src/config/db');
const userModel = require('../src/models/userModel');

// Public sign-up only creates students, so staff go straight into the database.
// They sign in with pass123.
const createStaff = async (name, email, role) =>
  userModel.create({ name, email, role, password: await bcrypt.hash('pass123', 4) });

// Every course needs a department
const createDepartment = async (tag) => {
  const { rows } = await pool.query(
    'INSERT INTO departments (name, code) VALUES ($1, $2) RETURNING id',
    ['Test Department ' + tag, 'T' + String(tag).slice(-9)]
  );
  return rows[0].id;
};

// The API never returns reset tokens, they only go out by email
const latestResetToken = async (userId) => {
  const { rows } = await pool.query(
    'SELECT token FROM password_resets WHERE user_id = $1 ORDER BY id DESC LIMIT 1',
    [userId]
  );
  return rows[0]?.token;
};

// Outside production, emails are printed to the console. This keeps a list of them too.
const captureEmails = () => {
  const emails = [];
  const print = console.log;
  console.log = (...args) => {
    const [, field, value] = /^ {2}(To|Subject) *: (.*)$/.exec(args[0]) || [];
    if (field === 'To') emails.push({ to: value });
    if (field === 'Subject') emails.at(-1).subject = value;
    print(...args);
  };
  return emails;
};

const cleanUp = async (tag) => {
  const like = '%' + tag + '%';
  // offerings, schedules and registrations go with their course
  await pool.query(
    'DELETE FROM courses WHERE department_id IN (SELECT id FROM departments WHERE name LIKE $1)',
    [like]
  );
  await pool.query('DELETE FROM users WHERE email LIKE $1', [like]);
  await pool.query('DELETE FROM departments WHERE name LIKE $1', [like]);
  await pool.query('DELETE FROM school_faculties WHERE name LIKE $1', [like]);
};

module.exports = { createStaff, createDepartment, latestResetToken, captureEmails, cleanUp };
