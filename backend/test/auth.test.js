require('dotenv').config({ path: require('path').join(__dirname, '../.env') });
const http = require('http');
const app  = require('../src/app');
const pool = require('../src/config/db');
const { latestResetToken, cleanUp } = require('./helpers');

const PORT   = 5099; // isolated test port
const BASE   = `http://localhost:${PORT}/api`;
let   server;
let   failed = 0;
let   token  = '';
let   userId;
let   resetToken = '';
const TS         = Date.now();
const TEST_EMAIL = `test_${TS}@ucrp.test`;

// ─── helpers ────────────────────────────────────────────────────────────────

const req = (method, path, body, authToken) =>
  new Promise((resolve, reject) => {
    const payload = body ? JSON.stringify(body) : null;
    const options = {
      hostname: 'localhost',
      port: PORT,
      path: `/api${path}`,
      method,
      headers: {
        'Content-Type': 'application/json',
        ...(payload ? { 'Content-Length': Buffer.byteLength(payload) } : {}),
        ...(authToken ? { Authorization: `Bearer ${authToken}` } : {}),
      },
    };
    const r = http.request(options, (res) => {
      let data = '';
      res.on('data', (c) => (data += c));
      res.on('end', () => {
        try { resolve({ status: res.statusCode, body: JSON.parse(data) }); }
        catch { resolve({ status: res.statusCode, body: data }); }
      });
    });
    r.on('error', reject);
    if (payload) r.write(payload);
    r.end();
  });

const line  = () => console.log('─'.repeat(64));
const label = (title) => { line(); console.log(`  ${title}`); line(); };

const print = (method, path, status, body, expected) => {
  if (status !== expected) failed++;
  console.log(`${status === expected ? '✅' : '❌'}  ${method.padEnd(6)} /api${path}`);
  console.log(`   Status : ${status}${status === expected ? '' : ` (expected ${expected})`}`);
  console.log(`   Body   : ${JSON.stringify(body, null, 2).replace(/\n/g, '\n           ')}`);
  console.log();
};

// ─── test cases ─────────────────────────────────────────────────────────────

const run = async () => {
  await pool.query('SELECT NOW()');
  server = app.listen(PORT);
  console.log(`\n${'═'.repeat(64)}`);
  console.log('  UCRP API — Full Transaction Log');
  console.log(`${'═'.repeat(64)}\n`);

  // ── 1. Health ──────────────────────────────────────────────────
  label('1. Health Check');
  {
    const r = await req('GET', '/health');
    print('GET', '/health', r.status, r.body, 200);
  }

  // ── 2. Register — success ──────────────────────────────────────
  label('2. POST /auth/register — success (student)');
  {
    const r = await req('POST', '/auth/register', {
      name: 'Alice Mensah', email: TEST_EMAIL,
      password: 'password123', role: 'student',
    });
    print('POST', '/auth/register', r.status, r.body, 201);
    if (r.body.token) token = r.body.token;
    userId = r.body.user?.id;
  }

  // ── 3. Register — duplicate email ─────────────────────────────
  label('3. POST /auth/register — 409 duplicate email');
  {
    const r = await req('POST', '/auth/register', {
      name: 'Alice Again', email: TEST_EMAIL,
      password: 'password123', role: 'student',
    });
    print('POST', '/auth/register', r.status, r.body, 409);
  }

  // ── 4. Register — validation error ────────────────────────────
  label('4. POST /auth/register — 400 validation (missing name, bad email)');
  {
    const r = await req('POST', '/auth/register', {
      name: '', email: 'not-an-email', password: '123',
    });
    print('POST', '/auth/register', r.status, r.body, 400);
  }

  // ── 5. Login — success ────────────────────────────────────────
  label('5. POST /auth/login — success');
  {
    const r = await req('POST', '/auth/login', {
      email: TEST_EMAIL, password: 'password123',
    });
    print('POST', '/auth/login', r.status, r.body, 200);
    if (r.body.token) token = r.body.token;
  }

  // ── 6. Login — wrong password ─────────────────────────────────
  label('6. POST /auth/login — 401 wrong password');
  {
    const r = await req('POST', '/auth/login', {
      email: TEST_EMAIL, password: 'wrongpass',
    });
    print('POST', '/auth/login', r.status, r.body, 401);
  }

  // ── 7. Login — unknown email ──────────────────────────────────
  label('7. POST /auth/login — 401 unknown email');
  {
    const r = await req('POST', '/auth/login', {
      email: 'nobody@ucrp.test', password: 'password123',
    });
    print('POST', '/auth/login', r.status, r.body, 401);
  }

  // ── 8. GET /auth/me — with token ──────────────────────────────
  label('8. GET /auth/me — 200 authenticated');
  {
    const r = await req('GET', '/auth/me', null, token);
    print('GET', '/auth/me', r.status, r.body, 200);
  }

  // ── 9. GET /auth/me — no token ────────────────────────────────
  label('9. GET /auth/me — 401 no token');
  {
    const r = await req('GET', '/auth/me');
    print('GET', '/auth/me', r.status, r.body, 401);
  }

  // ── 10. GET /auth/me — bad token ──────────────────────────────
  label('10. GET /auth/me — 401 invalid token');
  {
    const r = await req('GET', '/auth/me', null, 'bad.token.here');
    print('GET', '/auth/me', r.status, r.body, 401);
  }

  // ── 11. Forgot password — known email ─────────────────────────
  label('11. POST /auth/forgot-password — known email');
  {
    const r = await req('POST', '/auth/forgot-password', { email: TEST_EMAIL });
    print('POST', '/auth/forgot-password', r.status, r.body, 200);
    resetToken = await latestResetToken(userId);
  }

  // ── 12. Forgot password — unknown email ───────────────────────
  label('12. POST /auth/forgot-password — unknown email (same 200, anti-enumeration)');
  {
    const r = await req('POST', '/auth/forgot-password', { email: 'ghost@ucrp.test' });
    print('POST', '/auth/forgot-password', r.status, r.body, 200);
  }

  // ── 13. Reset password — success ──────────────────────────────
  label('13. POST /auth/reset-password — success');
  {
    const r = await req('POST', '/auth/reset-password', {
      token: resetToken, password: 'newpassword456',
    });
    print('POST', '/auth/reset-password', r.status, r.body, 200);
  }

  // ── 14. Reset password — reuse same token ─────────────────────
  label('14. POST /auth/reset-password — 400 token already used');
  {
    const r = await req('POST', '/auth/reset-password', {
      token: resetToken, password: 'anotherpass',
    });
    print('POST', '/auth/reset-password', r.status, r.body, 400);
  }

  // ── 15. Login with new password ───────────────────────────────
  label('15. POST /auth/login — success with new password after reset');
  {
    const r = await req('POST', '/auth/login', {
      email: TEST_EMAIL, password: 'newpassword456',
    });
    print('POST', '/auth/login', r.status, r.body, 200);
  }

  // ── 16. 404 unknown route ─────────────────────────────────────
  label('16. GET /api/unknown — 404');
  {
    const r = await req('GET', '/unknown');
    print('GET', '/unknown', r.status, r.body, 404);
  }

  line();
  console.log(failed ? `  ${failed} of 16 steps failed` : '  All 16 steps passed');
  line();
  console.log();
  if (failed > 0) process.exitCode = 1;
};

run()
  .finally(() => cleanUp(TS))
  .catch((err) => { console.error('Test runner error:', err); process.exitCode = 1; })
  .finally(() => { server?.close(); return pool.end(); });
