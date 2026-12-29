// Creates an admin account. Public sign-up only makes students, so this is how
// the first admin gets in; after that, admins can add staff on the Users page.
//
//   npm run create-admin
//
// It asks for a name, email and password. To run it without a terminal, set
// ADMIN_NAME, ADMIN_EMAIL and ADMIN_PASSWORD instead.

const readline = require('readline');
const { Writable } = require('stream');
const bcrypt = require('bcryptjs');
const { validationResult } = require('express-validator');
const pool = require('./db');
const { text, email: validEmail, newPassword } = require('../middleware/validators');
const userModel = require('../models/userModel');

const askForDetails = async () => {
  let hideTyping = false;
  const output = new Writable({
    write(chunk, encoding, done) {
      if (!hideTyping) process.stdout.write(chunk, encoding);
      done();
    },
  });
  const rl = readline.createInterface({ input: process.stdin, output, terminal: true });
  const ask = (question) => new Promise((resolve) => rl.question(question, resolve));
  const askHidden = async (question) => {
    process.stdout.write(question);
    hideTyping = true;
    const answer = await ask('');
    hideTyping = false;
    process.stdout.write('\n');
    return answer;
  };

  const name     = await ask('Name: ');
  const email    = await ask('Email: ');
  const password = await askHidden('Password (hidden while you type): ');
  const repeated = await askHidden('Password again: ');
  rl.close();

  if (password !== repeated) throw new Error('the two passwords are different');
  return { name, email, password };
};

const getDetails = () => {
  const { ADMIN_NAME, ADMIN_EMAIL, ADMIN_PASSWORD } = process.env;
  if (ADMIN_NAME || ADMIN_EMAIL || ADMIN_PASSWORD)
    return { name: ADMIN_NAME, email: ADMIN_EMAIL, password: ADMIN_PASSWORD };
  if (!process.stdin.isTTY)
    throw new Error('no terminal to ask in, so set ADMIN_NAME, ADMIN_EMAIL and ADMIN_PASSWORD');
  return askForDetails();
};

const createAdmin = async () => {
  // Same rules as the API, so the email is stored the way sign-in looks it up
  const input = { body: await getDetails() };
  await text('name', 'Name', 120).run(input);
  await validEmail().run(input);
  await newPassword().run(input);
  const errors = validationResult(input);
  if (!errors.isEmpty()) throw new Error(errors.array().map((e) => e.msg).join(', '));

  const { name, email, password } = input.body;
  const hashed = await bcrypt.hash(password, Number(process.env.BCRYPT_SALT_ROUNDS) || 12);
  return userModel.create({ name, email, password: hashed, role: 'admin' });
};

createAdmin()
  .then((admin) => console.log(`Admin account created. Sign in as ${admin.email}`))
  .catch((err) => {
    const reason = err.code === '23505' ? 'that email already has an account' : err.message || err.code;
    console.error(`Could not create the admin account: ${reason}`);
    process.exitCode = 1;
  })
  .finally(() => pool.end());
