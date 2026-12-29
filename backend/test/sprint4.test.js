require('dotenv').config({ path: require('path').join(__dirname, '../.env') });
const http = require('http');
const app  = require('../src/app');
const pool = require('../src/config/db');
const { createStaff, createDepartment, cleanUp } = require('./helpers');

const PORT = 5094;
const TS   = Date.now();
let server, failed = 0;
let adminToken, advisorToken, studentToken, studentId, regId;

const req = (method, path, body, auth) => new Promise((resolve, reject) => {
  const payload = body ? JSON.stringify(body) : null;
  const r = http.request({
    hostname: 'localhost', port: PORT, path: '/api' + path, method,
    headers: {
      'Content-Type': 'application/json',
      ...(payload ? { 'Content-Length': Buffer.byteLength(payload) } : {}),
      ...(auth    ? { Authorization: 'Bearer ' + auth } : {}),
    },
  }, res => {
    let d = ''; res.on('data', c => d += c);
    res.on('end', () => { try { resolve({ s: res.statusCode, b: JSON.parse(d) }); } catch { resolve({ s: res.statusCode, b: d }); } });
  });
  r.on('error', reject);
  if (payload) r.write(payload);
  r.end();
});

const ok = (label, s, b, expected = 200) => {
  if (s !== expected) failed++;
  console.log((s === expected ? '✅' : '❌') + ' ' + label + ' → ' + s + (b.error ? ' | ' + b.error : b.message ? ' | ' + b.message : ''));
};

const count = (label, list, expected) => {
  if (list?.length !== expected) failed++;
  console.log((list?.length === expected ? '   ' : '❌ ') + label + ': ' + list?.length + ' (expected ' + expected + ')');
};

// Staff can't sign up themselves, so they are added and then signed in
const staff = async (name, prefix, role) => {
  const email = prefix + TS + '@t.test';
  await createStaff(name, email, role);
  return req('POST', '/auth/login', { email, password: 'pass123' });
};

const run = async () => {
  await pool.query('SELECT NOW()');
  server = app.listen(PORT);
  await new Promise(r => setTimeout(r, 200));

  // seed users
  const [adm, adv, stu] = await Promise.all([
    staff('Admin',   'adm', 'admin'),
    staff('Advisor', 'adv', 'advisor'),
    req('POST', '/auth/register', { name: 'Student A', email: 'stu' + TS + '@t.test', password: 'pass123', role: 'student' }),
  ]);
  adminToken   = adm.b.token;
  advisorToken = adv.b.token;
  studentToken = stu.b.token;
  studentId    = stu.b.user.id;
  const advisorId = adv.b.user.id;

  console.log('\n' + '═'.repeat(60));
  console.log('  UCRP Sprint 4 — Advisor & Admin Smoke Test');
  console.log('═'.repeat(60));

  // ── Admin: user management ──────────────────────────────────
  const r1 = await req('GET', '/admin/users', null, adminToken);
  ok('GET  /admin/users', r1.s, r1.b);
  console.log('   total users:', r1.b.users?.length);

  const r2 = await req('GET', '/admin/users?role=student', null, adminToken);
  ok('GET  /admin/users?role=student', r2.s, r2.b);

  const r3 = await req('POST', '/admin/users', { name: 'New Faculty', email: 'nf' + TS + '@t.test', password: 'pass123', role: 'faculty' }, adminToken);
  ok('POST /admin/users (create user)', r3.s, r3.b, 201);
  const newUserId = r3.b.user?.id;

  const r4 = await req('PUT', '/admin/users/' + newUserId, { role: 'advisor' }, adminToken);
  ok('PUT  /admin/users/:id (change role → advisor)', r4.s, r4.b);

  const r5 = await req('PATCH', '/admin/users/' + newUserId + '/deactivate', null, adminToken);
  ok('PATCH /admin/users/:id/deactivate', r5.s, r5.b);

  const r6 = await req('PATCH', '/admin/users/' + newUserId + '/reactivate', null, adminToken);
  ok('PATCH /admin/users/:id/reactivate', r6.s, r6.b);

  // ── Admin: stats ────────────────────────────────────────────
  const r7 = await req('GET', '/admin/stats', null, adminToken);
  ok('GET  /admin/stats', r7.s, r7.b);
  console.log('   roles:', r7.b.stats?.users?.map(u => u.role + ':' + u.count).join(', '));

  // ── Admin: advisor assignments ──────────────────────────────
  const r8 = await req('GET', '/admin/advisors', null, adminToken);
  ok('GET  /admin/advisors', r8.s, r8.b);

  const r9 = await req('GET', '/admin/students/unassigned', null, adminToken);
  ok('GET  /admin/students/unassigned', r9.s, r9.b);
  console.log('   unassigned students:', r9.b.students?.length);

  const r10 = await req('POST', '/admin/assignments', { advisor_id: advisorId, student_id: studentId }, adminToken);
  ok('POST /admin/assignments (assign student to advisor)', r10.s, r10.b);

  // ── Advisor: students ───────────────────────────────────────
  const r11 = await req('GET', '/advisor/students', null, advisorToken);
  ok('GET  /advisor/students', r11.s, r11.b);
  count('assigned students', r11.b.students, 1);

  const r12 = await req('GET', '/advisor/students/' + studentId + '/history', null, advisorToken);
  ok('GET  /advisor/students/:id/history', r12.s, r12.b);

  const r13 = await req('GET', '/advisor/approvals/pending', null, advisorToken);
  ok('GET  /advisor/approvals/pending (empty)', r13.s, r13.b);
  count('pending', r13.b.approvals, 0);

  // ── Create a registration to approve ────────────────────────
  const cr  = await staff('Fac', 'fac', 'faculty');
  const crs = await req('POST', '/faculty/courses', { code: 'SP' + TS.toString().slice(-3), name: 'Sprint4 Course', credits: 3, department_id: await createDepartment(TS) }, cr.b.token);
  const off = await req('POST', '/faculty/offerings', { course_id: crs.b.course.id, semester: 'Fall', academic_year: 2026, max_enrollment: 30 }, cr.b.token);
  const reg = await req('POST', '/registrations', { offering_id: off.b.offering.id }, studentToken);
  ok('POST /registrations (student registers)', reg.s, reg.b, 201);
  regId = reg.b.registration?.id;

  const r14 = await req('GET', '/advisor/approvals/pending', null, advisorToken);
  ok('GET  /advisor/approvals/pending (1 item)', r14.s, r14.b);
  count('pending', r14.b.approvals, 1);

  const r15 = await req('PATCH', '/advisor/approvals/' + regId + '/approve', null, advisorToken);
  ok('PATCH /advisor/approvals/:id/approve', r15.s, r15.b);

  // ── Reject flow ─────────────────────────────────────────────
  const stu2 = await req('POST', '/auth/register', { name: 'Stu2', email: 'stu2' + TS + '@t.test', password: 'pass123', role: 'student' });
  await req('POST', '/admin/assignments', { advisor_id: advisorId, student_id: stu2.b.user.id }, adminToken);
  const reg2 = await req('POST', '/registrations', { offering_id: off.b.offering.id }, stu2.b.token);
  const r16  = await req('PATCH', '/advisor/approvals/' + reg2.b.registration.id + '/reject', { reason: 'Prerequisites not met' }, advisorToken);
  ok('PATCH /advisor/approvals/:id/reject', r16.s, r16.b);

  // ── History ─────────────────────────────────────────────────
  const r19 = await req('GET', '/advisor/approvals/all', null, advisorToken);
  ok('GET  /advisor/approvals/all', r19.s, r19.b);
  count('history entries', r19.b.approvals, 2);

  // ── RBAC ────────────────────────────────────────────────────
  const r17 = await req('GET', '/admin/users', null, advisorToken);
  ok('GET  /admin/users as advisor (403)', r17.s, r17.b, 403);

  const r18 = await req('GET', '/advisor/students', null, studentToken);
  ok('GET  /advisor/students as student (403)', r18.s, r18.b, 403);

  console.log('═'.repeat(60));
  console.log(failed ? '  ' + failed + ' checks failed' : '  All tests passed');
  console.log('═'.repeat(60) + '\n');
  if (failed > 0) process.exitCode = 1;
};

run()
  .finally(() => cleanUp(TS))
  .catch(e => { console.error('Test failed:', e); process.exitCode = 1; })
  .finally(() => { server?.close(); return pool.end(); });
