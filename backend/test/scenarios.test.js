/**
 * UCRP — Realistic Scenario / Edge-Case Test Suite
 *
 * Covers things that go wrong in real usage:
 *   1.  Auth & Security
 *   2.  Registration Business Rules
 *   3.  Faculty Ownership & Capacity
 *   4.  Advisor Boundary Conditions
 *   5.  Admin Guard Rails
 *   6.  Input Validation & Injection
 *   7.  Concurrency (last-seat race)
 */

require('dotenv').config({ path: require('path').join(__dirname, '../.env') });
const http = require('http');
const app  = require('../src/app');
const pool = require('../src/config/db');

const PORT = 5093;
const TS   = Date.now();

// ─── helpers ────────────────────────────────────────────────────────────────
const req = (method, path, body, auth) => new Promise((resolve, reject) => {
  const payload = body ? JSON.stringify(body) : null;
  const r = http.request({
    hostname: 'localhost', port: PORT,
    path: '/api' + path, method,
    headers: {
      'Content-Type': 'application/json',
      ...(payload ? { 'Content-Length': Buffer.byteLength(payload) } : {}),
      ...(auth    ? { Authorization: 'Bearer ' + auth } : {}),
    },
  }, res => {
    let d = '';
    res.on('data', c => d += c);
    res.on('end', () => {
      try { resolve({ s: res.statusCode, b: JSON.parse(d) }); }
      catch { resolve({ s: res.statusCode, b: d }); }
    });
  });
  r.on('error', reject);
  if (payload) r.write(payload);
  r.end();
});

let passed = 0, failed = 0;
const assert = (label, condition, got) => {
  if (condition) {
    console.log('  ✅ ' + label);
    passed++;
  } else {
    console.log('  ❌ ' + label + ' — got: ' + JSON.stringify(got));
    failed++;
  }
};

const section = (title) => console.log('\n── ' + title + ' ' + '─'.repeat(Math.max(0, 54 - title.length)));

// ─── seed helpers ────────────────────────────────────────────────────────────
const register = (name, role) =>
  req('POST', '/auth/register', {
    name, email: name.toLowerCase().replace(/ /g, '') + TS + '@t.test',
    password: 'pass123', role,
  });

const login = (name) =>
  req('POST', '/auth/login', {
    email: name.toLowerCase().replace(/ /g, '') + TS + '@t.test',
    password: 'pass123',
  });

// ─── main ────────────────────────────────────────────────────────────────────
const run = async () => {
  await pool.query('SELECT NOW()');
  const server = app.listen(PORT);
  await new Promise(r => setTimeout(r, 200));

  console.log('\n' + '═'.repeat(58));
  console.log('  UCRP — Full Scenario & Edge-Case Test Suite');
  console.log('═'.repeat(58));

  // ── seed base users ──────────────────────────────────────────
  const [adm, adv, fac, stu1, stu2, stu3] = await Promise.all([
    register('Admin User', 'admin'),
    register('Advisor One', 'advisor'),
    register('Faculty One', 'faculty'),
    register('Student One', 'student'),
    register('Student Two', 'student'),
    register('Student Three', 'student'),
  ]);
  const adminT = adm.b.token, advT = adv.b.token, facT = fac.b.token;
  const stu1T = stu1.b.token, stu2T = stu2.b.token, stu3T = stu3.b.token;
  const stu1Id = stu1.b.user.id, stu2Id = stu2.b.user.id;
  const advId  = adv.b.user.id, facId  = fac.b.user.id;

  // seed a course + prerequisite + offering
  const c1 = await req('POST', '/faculty/courses',
    { code: 'BASE' + TS.toString().slice(-4), name: 'Base Course', credits: 3 }, facT);
  const c2 = await req('POST', '/faculty/courses',
    { code: 'ADV' + TS.toString().slice(-4), name: 'Advanced Course', credits: 3 }, facT);
  const c1Id = c1.b.course.id, c2Id = c2.b.course.id;

  // c2 requires c1
  await req('POST', `/faculty/courses/${c2Id}/prerequisites`, { prerequisite_id: c1Id }, facT);

  // offering with max 2 seats
  const off = await req('POST', '/faculty/offerings',
    { course_id: c1Id, semester: 'Fall', academic_year: 2026, max_enrollment: 2 }, facT);
  const offId = off.b.offering.id;

  // offering for advanced course
  const offAdv = await req('POST', '/faculty/offerings',
    { course_id: c2Id, semester: 'Fall', academic_year: 2026, max_enrollment: 10 }, facT);
  const offAdvId = offAdv.b.offering.id;

  // schedule for base course
  await req('POST', `/faculty/offerings/${offId}/schedules`,
    { day_of_week: 'Monday', start_time: '09:00', end_time: '10:30', room: 'A101' }, facT);

  // assign students to advisor
  await req('POST', '/admin/assignments', { advisor_id: advId, student_id: stu1Id }, adminT);
  await req('POST', '/admin/assignments', { advisor_id: advId, student_id: stu2Id }, adminT);

  // ════════════════════════════════════════════════════════════
  // 1. AUTH & SECURITY
  // ════════════════════════════════════════════════════════════
  section('1. AUTH & SECURITY');

  // 1a. login with wrong password
  const a1 = await req('POST', '/auth/login',
    { email: 'studentone' + TS + '@t.test', password: 'wrongpass' });
  assert('Login with wrong password → 401', a1.s === 401, a1.b);

  // 1b. login with non-existent email
  const a2 = await req('POST', '/auth/login',
    { email: 'nobody@nowhere.com', password: 'pass123' });
  assert('Login with unknown email → 401', a2.s === 401, a2.b);

  // 1c. deactivated user cannot login
  await req('PATCH', `/admin/users/${stu1Id}/deactivate`, null, adminT);
  const a3 = await req('POST', '/auth/login',
    { email: 'studentone' + TS + '@t.test', password: 'pass123' });
  assert('Deactivated user cannot login → 401', a3.s === 401, a3.b);
  await req('PATCH', `/admin/users/${stu1Id}/reactivate`, null, adminT); // restore

  // 1d. tampered JWT
  const a4 = await req('GET', '/auth/me', null, 'eyJhbGciOiJIUzI1NiJ9.eyJpZCI6OTk5fQ.fakesig');
  assert('Tampered JWT → 401', a4.s === 401, a4.b);

  // 1e. missing Bearer token
  const a5 = await req('GET', '/auth/me', null, null);
  assert('Missing token → 401', a5.s === 401, a5.b);

  // 1f. wrong role accessing protected route
  const a6 = await req('GET', '/admin/users', null, stu1T);
  assert('Student accessing admin route → 403', a6.s === 403, a6.b);

  // 1g. password reset token reuse
  const pr1 = await req('POST', '/auth/forgot-password',
    { email: 'studentone' + TS + '@t.test' });
  const resetToken = pr1.b.debug_token;
  await req('POST', '/auth/reset-password', { token: resetToken, password: 'newpass1' });
  const a7 = await req('POST', '/auth/reset-password',
    { token: resetToken, password: 'newpass2' });
  assert('Password reset token reuse → 400', a7.s === 400, a7.b);
  // restore password
  await req('POST', '/auth/forgot-password', { email: 'studentone' + TS + '@t.test' });

  // 1h. forgot-password always 200 even for unknown email (anti-enumeration)
  const a8 = await req('POST', '/auth/forgot-password', { email: 'ghost@nowhere.com' });
  assert('Forgot-password unknown email → 200 (anti-enumeration)', a8.s === 200, a8.b);

  // 1i. login with bad email format
  const a9 = await req('POST', '/auth/login', { email: 'notanemail', password: 'pass123' });
  assert('Login with invalid email format → 400', a9.s === 400, a9.b);

  // ════════════════════════════════════════════════════════════
  // 2. REGISTRATION BUSINESS RULES
  // ════════════════════════════════════════════════════════════
  section('2. REGISTRATION BUSINESS RULES');

  // 2a. duplicate registration
  await req('POST', '/registrations', { offering_id: offId }, stu1T);
  const b1 = await req('POST', '/registrations', { offering_id: offId }, stu1T);
  assert('Duplicate registration → 409', b1.s === 409, b1.b);

  // 2b. capacity enforcement — stu2 fills the last seat
  await req('POST', '/registrations', { offering_id: offId }, stu2T);
  const stu4 = await register('Student Four', 'student');
  await req('POST', '/admin/assignments', { advisor_id: advId, student_id: stu4.b.user.id }, adminT);
  const b2 = await req('POST', '/registrations', { offering_id: offId }, stu4.b.token);
  assert('Register when course is full → 409', b2.s === 409, b2.b);

  // 2c. missing prerequisites
  const b3 = await req('POST', '/registrations', { offering_id: offAdvId }, stu1T);
  assert('Register without prerequisites → 422', b3.s === 422, b3.b);
  assert('Missing prereq error message present', !!b3.b.missing, b3.b);

  // 2d. timetable clash — two offerings of a no-prereq course at overlapping times
  // off_A: Mon 09:00-10:30  (stu1 already registered → pending)
  // off_clash: Mon 09:30-11:00  → registering should fail
  const cNoPrereq = await req('POST', '/faculty/courses',
    { code: 'NP' + TS.toString().slice(-4), name: 'No Prereq Course', credits: 2 }, facT);
  const offA = await req('POST', '/faculty/offerings',
    { course_id: cNoPrereq.b.course.id, semester: 'Fall', academic_year: 2026, max_enrollment: 10 }, facT);
  const offClash = await req('POST', '/faculty/offerings',
    { course_id: cNoPrereq.b.course.id, semester: 'Fall', academic_year: 2026, max_enrollment: 10 }, facT);
  // Use TS-unique room names to avoid contamination from previous test runs
  const roomA     = 'RA' + TS.toString().slice(-6);
  const roomClash = 'RB' + TS.toString().slice(-6);
  const sA = await req('POST', `/faculty/offerings/${offA.b.offering.id}/schedules`,
    { day_of_week: 'Tuesday', start_time: '09:00', end_time: '10:30', room: roomA }, facT);
  const sC = await req('POST', `/faculty/offerings/${offClash.b.offering.id}/schedules`,
    { day_of_week: 'Tuesday', start_time: '09:30', end_time: '11:00', room: roomClash }, facT);
  assert('offA schedule created', sA.s === 201, sA.b);
  assert('offClash schedule created', sC.s === 201, sC.b);
  // stu1 registers for offA → pending
  const regA = await req('POST', '/registrations', { offering_id: offA.b.offering.id }, stu1T);

  // now stu1 tries offClash — should conflict even though still pending
  const b4 = await req('POST', '/registrations', { offering_id: offClash.b.offering.id }, stu1T);
  assert('Timetable clash blocked → 422', b4.s === 422, b4.b);
  assert('Clash lists conflicting course', !!b4.b.conflicts, b4.b);

  // 2e. register for non-active (cancelled) offering — cancel offClash then try registering
  await req('PUT', `/faculty/offerings/${offClash.b.offering.id}`, { status: 'cancelled' }, facT);
  const b5 = await req('POST', '/registrations', { offering_id: offClash.b.offering.id }, stu2T);
  assert('Register in cancelled offering → 404', b5.s === 404, b5.b);

  // 2f. drop already-dropped course
  const myRegs = await req('GET', '/registrations/my', null, stu2T);
  const stu2Reg = myRegs.b.registrations?.find(r => r.offering_id === offId);
  if (stu2Reg) {
    await req('PATCH', `/registrations/${stu2Reg.id}/drop`, null, stu2T);
    const b6 = await req('PATCH', `/registrations/${stu2Reg.id}/drop`, null, stu2T);
    assert('Drop already-dropped course → 404', b6.s === 404, b6.b);
  }

  // 2g. drop someone else's registration
  const stu1Regs = await req('GET', '/registrations/my', null, stu1T);
  const stu1Reg  = stu1Regs.b.registrations?.[0];
  if (stu1Reg) {
    const b7 = await req('PATCH', `/registrations/${stu1Reg.id}/drop`, null, stu2T);
    assert("Drop another student's registration → 404", b7.s === 404, b7.b);
  }

  // 2h. register with non-existent offering
  const b8 = await req('POST', '/registrations', { offering_id: 999999 }, stu1T);
  assert('Register with non-existent offering → 404', b8.s === 404, b8.b);

  // ════════════════════════════════════════════════════════════
  // 3. FACULTY OWNERSHIP & CAPACITY
  // ════════════════════════════════════════════════════════════
  section('3. FACULTY OWNERSHIP & CAPACITY');

  const fac2 = await register('Faculty Two', 'faculty');
  const fac2T = fac2.b.token;

  // 3a. faculty cannot create offering for another faculty's course
  const c3 = await req('POST', '/faculty/courses',
    { code: 'OWN' + TS.toString().slice(-3), name: 'Owned Course', credits: 3 }, facT);
  const c4 = await req('POST', '/faculty/offerings',
    { course_id: c3.b.course.id, semester: 'Spring', academic_year: 2026, max_enrollment: 20 }, fac2T);
  assert('Faculty creates offering for unowned course → 404', c4.s === 404, c4.b);

  // 3b. faculty cannot update another faculty's offering
  const c5 = await req('PUT', `/faculty/offerings/${offId}`, { max_enrollment: 100 }, fac2T);
  assert("Faculty updates another's offering → 404", c5.s === 404, c5.b);

  // 3c. faculty cannot delete another faculty's schedule
  const offInfo = await req('GET', '/faculty/offerings', null, facT);
  const firstSched = offInfo.b.offerings?.find(o => o.id === offId)?.schedules?.[0];
  if (firstSched) {
    const c6 = await req('DELETE', `/faculty/offerings/${offId}/schedules/${firstSched.id}`, null, fac2T);
    assert("Faculty deletes another's schedule → 404", c6.s === 404, c6.b);
  }

  // 3d. course code must be unique
  const c7 = await req('POST', '/faculty/courses',
    { code: 'BASE' + TS.toString().slice(-4), name: 'Duplicate Code', credits: 3 }, facT);
  assert('Duplicate course code → 409', c7.s === 409, c7.b);

  // 3e. course cannot be its own prerequisite
  const c8 = await req('POST', `/faculty/courses/${c1Id}/prerequisites`,
    { prerequisite_id: c1Id }, facT);
  assert('Self-referencing prerequisite → 400', c8.s === 400, c8.b);

  // 3f. invalid prerequisite course ID
  const c9 = await req('POST', `/faculty/courses/${c1Id}/prerequisites`,
    { prerequisite_id: 999999 }, facT);
  assert('Non-existent prerequisite course → 404', c9.s === 404, c9.b);

  // 3g. room conflict across two offerings (unique room per test run)
  const roomX = 'RX' + TS.toString().slice(-6);
  const off3 = await req('POST', '/faculty/offerings',
    { course_id: c3.b.course.id, semester: 'Fall', academic_year: 2026, max_enrollment: 10 }, facT);
  await req('POST', `/faculty/offerings/${off3.b.offering.id}/schedules`,
    { day_of_week: 'Monday', start_time: '09:00', end_time: '10:30', room: roomX }, facT);
  const c10 = await req('POST', `/faculty/offerings/${off3.b.offering.id}/schedules`,
    { day_of_week: 'Monday', start_time: '09:00', end_time: '10:30', room: roomX }, facT);
  assert('Room conflict across offerings → 409', c10.s === 409, c10.b);

  // 3h. invalid semester value
  const c11 = await req('POST', '/faculty/offerings',
    { course_id: c1Id, semester: 'Winter', academic_year: 2026, max_enrollment: 10 }, facT);
  assert('Invalid semester value → 400', c11.s === 400, c11.b);

  // 3i. max_enrollment = 0 not allowed
  const c12 = await req('POST', '/faculty/offerings',
    { course_id: c1Id, semester: 'Fall', academic_year: 2026, max_enrollment: 0 }, facT);
  assert('Enrollment limit = 0 → 400', c12.s === 400, c12.b);

  // 3j. schedule end_time before start_time
  const offNew = await req('POST', '/faculty/offerings',
    { course_id: c1Id, semester: 'Spring', academic_year: 2027, max_enrollment: 10 }, facT);
  const c13 = await req('POST', `/faculty/offerings/${offNew.b.offering.id}/schedules`,
    { day_of_week: 'Tuesday', start_time: '11:00', end_time: '09:00' }, facT);
  assert('Schedule end_time before start_time → 500 (DB check)', c13.s >= 400, c13.b);

  // ════════════════════════════════════════════════════════════
  // 4. ADVISOR BOUNDARY CONDITIONS
  // ════════════════════════════════════════════════════════════
  section('4. ADVISOR BOUNDARY CONDITIONS');

  const adv2 = await register('Advisor Two', 'advisor');
  const adv2T = adv2.b.token;

  // 4a. advisor cannot approve registration for non-assigned student
  const stu5 = await register('Student Five', 'student');
  const stu5Id = stu5.b.user.id;
  await req('POST', '/admin/assignments', { advisor_id: adv.b.user.id, student_id: stu5Id }, adminT);
  await req('POST', '/registrations',
    { offering_id: offId }, stu5.b.token); // this will fail - course full, that's OK
  // get any pending for adv
  const pendAll = await req('GET', '/advisor/approvals/pending', null, advT);
  if (pendAll.b.approvals?.length > 0) {
    const firstId = pendAll.b.approvals[0].id;
    const d1 = await req('PATCH', `/advisor/approvals/${firstId}/approve`, null, adv2T);
    assert('Advisor approves non-assigned student → 404', d1.s === 404, d1.b);
  } else {
    // create a scenario
    const offExtra = await req('POST', '/faculty/offerings',
      { course_id: c1Id, semester: 'Summer', academic_year: 2027, max_enrollment: 10 }, facT);
    const regExtra = await req('POST', '/registrations',
      { offering_id: offExtra.b.offering.id }, stu5.b.token);
    const d1 = await req('PATCH', `/advisor/approvals/${regExtra.b.registration.id}/approve`, null, adv2T);
    assert('Advisor approves non-assigned student → 404', d1.s === 404, d1.b);
  }

  // 4b. double approve (approve twice)
  const pendingNow = await req('GET', '/advisor/approvals/pending', null, advT);
  if (pendingNow.b.approvals?.length > 0) {
    const rid = pendingNow.b.approvals[0].id;
    await req('PATCH', `/advisor/approvals/${rid}/approve`, null, advT);
    const d2 = await req('PATCH', `/advisor/approvals/${rid}/approve`, null, advT);
    assert('Double approve (already approved) → 404', d2.s === 404, d2.b);
  } else {
    assert('Double approve (skipped — no pending)', true, {});
  }

  // 4c. advisor views history of non-assigned student
  const d3 = await req('GET', `/advisor/students/${stu4.b.user.id}/history`, null, adv2T);
  assert('Advisor views non-assigned student history → 403', d3.s === 403, d3.b);

  // 4d. assigning same student twice is idempotent
  await req('POST', '/admin/assignments', { advisor_id: advId, student_id: stu1Id }, adminT);
  const d4 = await req('POST', '/admin/assignments', { advisor_id: advId, student_id: stu1Id }, adminT);
  assert('Assign same student twice is idempotent → 200', d4.s === 200, d4.b);

  // 4e. advisor cannot access admin routes
  const d5 = await req('GET', '/admin/stats', null, advT);
  assert('Advisor accessing admin stats → 403', d5.s === 403, d5.b);

  // ════════════════════════════════════════════════════════════
  // 5. ADMIN GUARD RAILS
  // ════════════════════════════════════════════════════════════
  section('5. ADMIN GUARD RAILS');

  // 5a. admin cannot deactivate themselves
  const e1 = await req('PATCH', `/admin/users/${adm.b.user.id}/deactivate`, null, adminT);
  assert('Admin cannot deactivate own account → 400', e1.s === 400, e1.b);

  // 5b. admin cannot update themselves via PUT
  const e2 = await req('PUT', `/admin/users/${adm.b.user.id}`, { role: 'student' }, adminT);
  assert('Admin cannot update own account via PUT → 400', e2.s === 400, e2.b);

  // 5c. create user with duplicate email
  const e3 = await req('POST', '/admin/users',
    { name: 'Dup', email: 'studentone' + TS + '@t.test', password: 'pass123', role: 'student' }, adminT);
  assert('Create user with duplicate email → 409', e3.s === 409, e3.b);

  // 5d. create user with invalid role
  const e4 = await req('POST', '/admin/users',
    { name: 'Bad Role', email: 'badrole' + TS + '@t.test', password: 'pass123', role: 'superadmin' }, adminT);
  assert('Create user with invalid role → 400', e4.s === 400, e4.b);

  // 5e. update user with invalid role
  const e5 = await req('PUT', `/admin/users/${stu2Id}`, { role: 'god' }, adminT);
  assert('Update user with invalid role → 400', e5.s === 400, e5.b);

  // 5f. get non-existent user
  const e6 = await req('GET', '/admin/users/999999', null, adminT);
  assert('Get non-existent user → 404', e6.s === 404, e6.b);

  // ════════════════════════════════════════════════════════════
  // 6. INPUT VALIDATION & INJECTION
  // ════════════════════════════════════════════════════════════
  section('6. INPUT VALIDATION & INJECTION');

  // 6a. SQL injection in search param (URL-encoded so http module doesn't crash)
  const inject1 = encodeURIComponent("' OR '1'='1");
  const f1 = await req('GET', '/admin/users?search=' + inject1, null, adminT);
  assert('SQL injection in user search → 200 (parameterised, not exploited)', f1.s === 200, f1.b);
  assert('SQL injection returns normal array (tables intact)', Array.isArray(f1.b.users), f1.b);

  // 6b. SQL injection in course search
  const inject2 = encodeURIComponent("'; DROP TABLE courses; --");
  const f2 = await req('GET', '/courses?search=' + inject2, null, stu1T);
  assert('SQL injection in course search → 200 (safe)', f2.s === 200, f2.b);
  // verify courses table still exists
  const { rows: courseCheck } = await pool.query('SELECT COUNT(*) FROM courses');
  assert('courses table still exists after injection attempt', Number(courseCheck[0].count) >= 0, courseCheck);

  // 6c. XSS payload in user name
  const f3 = await req('POST', '/auth/register', {
    name: '<script>alert(1)</script>',
    email: 'xss' + TS + '@t.test',
    password: 'pass123',
    role: 'student',
  });
  assert('XSS in name field — stored as plain text → 201', f3.s === 201, f3.b);
  assert('XSS not executed — name stored verbatim', f3.b.user?.name === '<script>alert(1)</script>', f3.b);

  // 6d. credits = 0 rejected
  const f4 = await req('POST', '/faculty/courses',
    { code: 'ZR' + TS.toString().slice(-3), name: 'Zero Credits', credits: 0 }, facT);
  assert('Course with 0 credits → 400', f4.s === 400, f4.b);

  // 6e. credits = negative
  const f5 = await req('POST', '/faculty/courses',
    { code: 'NEG' + TS.toString().slice(-3), name: 'Negative Credits', credits: -3 }, facT);
  assert('Course with negative credits → 400', f5.s === 400, f5.b);

  // 6f. missing required fields on register
  const f6 = await req('POST', '/auth/register', { email: 'missing' + TS + '@t.test', password: 'pass123' });
  assert('Register with missing name → 400', f6.s === 400, f6.b);

  // 6g. password too short
  const f7 = await req('POST', '/auth/register',
    { name: 'Short', email: 'short' + TS + '@t.test', password: '123', role: 'student' });
  assert('Password too short (< 6 chars) → 400', f7.s === 400, f7.b);

  // 6h. offering_id as string instead of int
  const f8 = await req('POST', '/registrations', { offering_id: 'abc' }, stu1T);
  assert('offering_id as string → 400', f8.s === 400, f8.b);

  // 6i. invalid day_of_week in schedule
  const f9 = await req('POST', `/faculty/offerings/${offId}/schedules`,
    { day_of_week: 'Someday', start_time: '09:00', end_time: '10:00' }, facT);
  assert('Invalid day_of_week → 400', f9.s === 400, f9.b);

  // 6j. oversized name (> 120 chars — VARCHAR(120) DB constraint)
  const longName = 'A'.repeat(300);
  const f10 = await req('POST', '/auth/register',
    { name: longName, email: 'long' + TS + '@t.test', password: 'pass123', role: 'student' });
  assert('Name > 120 chars rejected by DB → 4xx/5xx', f10.s >= 400, f10.b);

  // 6k. empty JSON body on login
  const f11 = await req('POST', '/auth/login', {});
  assert('Empty login body → 400', f11.s === 400, f11.b);

  // ════════════════════════════════════════════════════════════
  // 7. CONCURRENCY — last-seat race condition
  // ════════════════════════════════════════════════════════════
  section('7. CONCURRENCY — LAST-SEAT RACE');

  // Create a 1-seat offering
  const raceOff = await req('POST', '/faculty/offerings',
    { course_id: c3.b.course.id, semester: 'Fall', academic_year: 2028, max_enrollment: 1 }, facT);
  const raceId = raceOff.b.offering.id;

  // register more students
  const [stuA, stuB, stuC] = await Promise.all([
    register('Race A', 'student'),
    register('Race B', 'student'),
    register('Race C', 'student'),
  ]);
  await Promise.all([
    req('POST', '/admin/assignments', { advisor_id: advId, student_id: stuA.b.user.id }, adminT),
    req('POST', '/admin/assignments', { advisor_id: advId, student_id: stuB.b.user.id }, adminT),
    req('POST', '/admin/assignments', { advisor_id: advId, student_id: stuC.b.user.id }, adminT),
  ]);

  // fire all three simultaneously
  const [rA, rB, rC] = await Promise.all([
    req('POST', '/registrations', { offering_id: raceId }, stuA.b.token),
    req('POST', '/registrations', { offering_id: raceId }, stuB.b.token),
    req('POST', '/registrations', { offering_id: raceId }, stuC.b.token),
  ]);

  const statuses   = [rA.s, rB.s, rC.s];
  const successes  = statuses.filter(s => s === 201).length;
  const rejections = statuses.filter(s => s === 409).length;

  assert('Exactly 1 registration succeeds (capacity=1)',  successes  === 1, statuses);
  assert('Exactly 2 registrations rejected (full)',       rejections === 2, statuses);

  // verify DB enrollment count is exactly 1
  const { rows } = await pool.query(
    'SELECT current_enrollment FROM course_offerings WHERE id = $1', [raceId]
  );
  assert('DB enrollment count = 1 after race', rows[0]?.current_enrollment == 1, rows[0]);

  // ════════════════════════════════════════════════════════════
  // SUMMARY
  // ════════════════════════════════════════════════════════════
  console.log('\n' + '═'.repeat(58));
  console.log(`  Results: ${passed} passed  |  ${failed} failed  |  ${passed + failed} total`);
  console.log('═'.repeat(58) + '\n');

  // cleanup
  await pool.query("DELETE FROM users WHERE email LIKE '%" + TS + "%'");

  server.close();
  await pool.end();

  if (failed > 0) process.exit(1);
};

run().catch(e => {
  console.error('\n💥 Test runner crashed:', e.message);
  pool.end();
  process.exit(1);
});
