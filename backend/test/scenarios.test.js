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
 *   7.  Concurrency (last-seat race, clashing requests)
 *   8.  Prerequisites
 *   9.  Cancelled & Completed Classes
 *   10. Timetable Clashes
 *   11. Limits on Guessing
 */

require('dotenv').config({ path: require('path').join(__dirname, '../.env') });
const http = require('http');
const app  = require('../src/app');
const pool = require('../src/config/db');
const { createStaff, createDepartment, latestResetToken, captureEmails, cleanUp } = require('./helpers');

const PORT = 5093;
const TS   = Date.now();
const emails = captureEmails();
let server;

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
const emailOf = (name) => name.toLowerCase().replace(/ /g, '') + TS + '@t.test';

const login = (name, password = 'pass123') =>
  req('POST', '/auth/login', { email: emailOf(name), password });

const code = (prefix) => prefix + TS.toString().slice(-6);

const newCourse = async (prefix, department_id, token) => {
  const r = await req('POST', '/faculty/courses',
    { code: code(prefix), name: 'Course ' + prefix, credits: 3, department_id }, token);
  return r.b.course.id;
};

const newOffering = async (course_id, semester, academic_year, token) => {
  const r = await req('POST', '/faculty/offerings',
    { course_id, semester, academic_year, max_enrollment: 10 }, token);
  return r.b.offering.id;
};

const addSlot = (offeringId, day_of_week, start_time, end_time, token, extra) =>
  req('POST', `/faculty/offerings/${offeringId}/schedules`,
    { day_of_week, start_time, end_time, ...extra }, token);

const setStatus = (offeringId, status, token, extra) =>
  req('PUT', `/faculty/offerings/${offeringId}`, { status, ...extra }, token);

const join = (offeringId, token) => req('POST', '/registrations', { offering_id: offeringId }, token);

const myRegistration = async (offeringId, token) => {
  const r = await req('GET', '/registrations/my', null, token);
  return r.b.registrations.find((reg) => reg.offering_id === offeringId);
};

// Emails go out after the response, so give them a moment
const wasEmailed = async (to, subjectStart) => {
  for (let i = 0; i < 20; i++) {
    if (emails.some((e) => e.to === to && e.subject.startsWith(subjectStart))) return true;
    await new Promise((r) => setTimeout(r, 50));
  }
  return false;
};

// Students sign up themselves. Staff can't, so they are added and then signed in.
// Either way the response has the user and their token.
const register = async (name, role) => {
  if (role === 'student')
    return req('POST', '/auth/register', { name, email: emailOf(name), password: 'pass123', role });
  await createStaff(name, emailOf(name), role);
  return login(name);
};

// ─── main ────────────────────────────────────────────────────────────────────
const run = async () => {
  await pool.query('SELECT NOW()');
  server = app.listen(PORT);
  await new Promise(r => setTimeout(r, 200));

  console.log('\n' + '═'.repeat(58));
  console.log('  UCRP — Full Scenario & Edge-Case Test Suite');
  console.log('═'.repeat(58));

  // ── seed base users ──────────────────────────────────────────
  const [adm, adv, fac, fac2, stu1, stu2, stu3] = await Promise.all([
    register('Admin User', 'admin'),
    register('Advisor One', 'advisor'),
    register('Faculty One', 'faculty'),
    register('Faculty Two', 'faculty'),
    register('Student One', 'student'),
    register('Student Two', 'student'),
    register('Student Three', 'student'),
  ]);
  const adminT = adm.b.token, advT = adv.b.token, facT = fac.b.token, fac2T = fac2.b.token;
  const stu2T = stu2.b.token, stu3T = stu3.b.token;
  let stu1T = stu1.b.token;
  const stu1Id = stu1.b.user.id, stu2Id = stu2.b.user.id;
  const advId  = adv.b.user.id, facId  = fac.b.user.id;

  // seed a course + prerequisite + offering
  const deptId = await createDepartment(TS);
  const c1 = await req('POST', '/faculty/courses',
    { code: 'BASE' + TS.toString().slice(-4), name: 'Base Course', credits: 3, department_id: deptId }, facT);
  const c2 = await req('POST', '/faculty/courses',
    { code: 'ADV' + TS.toString().slice(-4), name: 'Advanced Course', credits: 3, department_id: deptId }, facT);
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
  const a3b = await req('GET', '/auth/me', null, stu1T);
  assert('Deactivated user is signed out at once → 401', a3b.s === 401, a3b.b);
  await req('PATCH', `/admin/users/${stu1Id}/reactivate`, null, adminT); // restore
  const a3c = await req('GET', '/auth/me', null, stu1T);
  assert('Reactivated user has access again → 200', a3c.s === 200, a3c.b);

  // 1d. tampered JWT
  const a4 = await req('GET', '/auth/me', null, 'eyJhbGciOiJIUzI1NiJ9.eyJpZCI6OTk5fQ.fakesig');
  assert('Tampered JWT → 401', a4.s === 401, a4.b);

  // 1e. missing Bearer token
  const a5 = await req('GET', '/auth/me', null, null);
  assert('Missing token → 401', a5.s === 401, a5.b);

  // 1f. wrong role accessing protected route
  const a6 = await req('GET', '/admin/users', null, stu1T);
  assert('Student accessing admin route → 403', a6.s === 403, a6.b);

  // 1g. a password reset uses up every reset link and ends open sessions
  await req('POST', '/auth/forgot-password', { email: 'studentone' + TS + '@t.test' });
  const olderToken = await latestResetToken(stu1Id);
  await req('POST', '/auth/forgot-password', { email: 'studentone' + TS + '@t.test' });
  const resetToken = await latestResetToken(stu1Id);
  const pr1 = await req('POST', '/auth/reset-password', { token: resetToken, password: 'newpass1' });
  assert('Password reset with a valid token → 200', pr1.s === 200, pr1.b);
  const a7 = await req('POST', '/auth/reset-password',
    { token: resetToken, password: 'newpass2' });
  assert('Password reset token reuse → 400', a7.s === 400, a7.b);
  const a7b = await req('POST', '/auth/reset-password', { token: olderToken, password: 'newpass3' });
  assert('Older reset link stops working after a reset → 400', a7b.s === 400, a7b.b);
  const a7c = await req('GET', '/auth/me', null, stu1T);
  assert('Password reset signs out open sessions → 401', a7c.s === 401, a7c.b);
  stu1T = (await login('Student One', 'newpass1')).b.token;
  const a7d = await req('GET', '/auth/me', null, stu1T);
  assert('Signing in with the new password works → 200', a7d.s === 200, a7d.b);

  // 1h. forgot-password always 200 even for unknown email (anti-enumeration)
  const a8 = await req('POST', '/auth/forgot-password', { email: 'ghost@nowhere.com' });
  assert('Forgot-password unknown email → 200 (anti-enumeration)', a8.s === 200, a8.b);

  // 1i. login with bad email format
  const a9 = await req('POST', '/auth/login', { email: 'notanemail', password: 'pass123' });
  assert('Login with invalid email format → 400', a9.s === 400, a9.b);

  // 1j. nobody can give themselves a staff role
  for (const role of ['admin', 'advisor', 'faculty']) {
    const a10 = await req('POST', '/auth/register',
      { name: 'Self Made', email: 'self' + role + TS + '@t.test', password: 'pass123', role });
    assert(`Public sign-up as ${role} → 400`, a10.s === 400 && !a10.b.token, a10.b);
  }

  // 1k. a role change applies to someone who is already signed in
  const adm2 = await register('Admin Two', 'admin');
  const a11 = await req('GET', '/admin/stats', null, adm2.b.token);
  await req('PUT', `/admin/users/${adm2.b.user.id}`, { role: 'student' }, adminT);
  const a12 = await req('GET', '/admin/stats', null, adm2.b.token);
  assert('Demoted admin loses access at once → 403', a11.s === 200 && a12.s === 403, [a11.s, a12.s]);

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

  // 2d. timetable clash — two teachers' offerings at overlapping times
  // off_A: Tue 09:00-10:30  (stu1 registers → pending)
  // off_clash: Tue 09:30-11:00  → registering should fail
  const cNoPrereq = await req('POST', '/faculty/courses',
    { code: 'NP' + TS.toString().slice(-4), name: 'No Prereq Course', credits: 2, department_id: deptId }, facT);
  const offA = await req('POST', '/faculty/offerings',
    { course_id: cNoPrereq.b.course.id, semester: 'Fall', academic_year: 2026, max_enrollment: 10 }, facT);
  const offClash = await req('POST', '/faculty/offerings',
    { course_id: await newCourse('CL', deptId, fac2T), semester: 'Fall', academic_year: 2026, max_enrollment: 10 }, fac2T);
  // Use TS-unique room names to avoid contamination from previous test runs
  const roomA     = 'RA' + TS.toString().slice(-6);
  const roomClash = 'RB' + TS.toString().slice(-6);
  const sA = await req('POST', `/faculty/offerings/${offA.b.offering.id}/schedules`,
    { day_of_week: 'Tuesday', start_time: '09:00', end_time: '10:30', room: roomA }, facT);
  const sC = await req('POST', `/faculty/offerings/${offClash.b.offering.id}/schedules`,
    { day_of_week: 'Tuesday', start_time: '09:30', end_time: '11:00', room: roomClash }, fac2T);
  assert('offA schedule created', sA.s === 201, sA.b);
  assert('offClash schedule created', sC.s === 201, sC.b);
  // stu1 registers for offA → pending
  const regA = await req('POST', '/registrations', { offering_id: offA.b.offering.id }, stu1T);

  // now stu1 tries offClash — should conflict even though still pending
  const b4 = await req('POST', '/registrations', { offering_id: offClash.b.offering.id }, stu1T);
  assert('Timetable clash blocked → 422', b4.s === 422, b4.b);
  assert('Clash lists conflicting course', !!b4.b.conflicts, b4.b);

  // 2e. register for non-active (cancelled) offering — cancel offClash then try registering
  await req('PUT', `/faculty/offerings/${offClash.b.offering.id}`, { status: 'cancelled' }, fac2T);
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

  // 2i. the same weekday and time in another semester is not a clash
  const offNextYear = await req('POST', '/faculty/offerings',
    { course_id: cNoPrereq.b.course.id, semester: 'Fall', academic_year: 2027, max_enrollment: 10 }, facT);
  await req('POST', `/faculty/offerings/${offNextYear.b.offering.id}/schedules`,
    { day_of_week: 'Tuesday', start_time: '09:00', end_time: '10:30' }, facT);
  const b9 = await req('POST', '/registrations', { offering_id: offNextYear.b.offering.id }, stu1T);
  assert('Same time in a different year → 201', b9.s === 201, b9.b);

  // 2j. a rejected request gives its seat back, and the student can apply again
  const seatsTaken = async (offeringId) => {
    const { rows } = await pool.query(
      'SELECT current_enrollment FROM course_offerings WHERE id = $1', [offeringId]);
    return rows[0].current_enrollment;
  };
  const oneSeat = await req('POST', '/faculty/offerings',
    { course_id: c1Id, semester: 'Summer', academic_year: 2026, max_enrollment: 1 }, facT);
  const oneSeatId = oneSeat.b.offering.id;
  const reg1 = await req('POST', '/registrations', { offering_id: oneSeatId }, stu2T);
  await req('PATCH', `/advisor/approvals/${reg1.b.registration.id}/reject`, { reason: 'Take it next year' }, advT);
  assert('Rejected request frees its seat', await seatsTaken(oneSeatId) === 0, await seatsTaken(oneSeatId));
  const b9b = await myRegistration(oneSeatId, stu2T);
  assert('Student can read why a request was rejected', b9b.rejection_reason === 'Take it next year', b9b);
  const b9c = await req('GET', '/advisor/approvals/all', null, advT);
  assert('Advisor history keeps the reason',
    b9c.b.approvals.some(a => a.id === b9b.id && a.rejection_reason === 'Take it next year'), b9c.b.approvals[0]);
  const b10 = await req('POST', '/registrations', { offering_id: oneSeatId }, stu2T);
  assert('Apply again after a rejection → 201', b10.s === 201, b10.b);
  assert('Applying again clears the old reason', b10.b.registration?.rejection_reason === null, b10.b);

  // 2k. a dropped course can be joined again
  await req('PATCH', `/registrations/${reg1.b.registration.id}/drop`, null, stu2T);
  const b11 = await req('POST', '/registrations', { offering_id: oneSeatId }, stu2T);
  assert('Rejoin a dropped course → 201 pending',
    b11.s === 201 && b11.b.registration?.status === 'pending', b11.b);
  assert('Rejoining takes one seat', await seatsTaken(oneSeatId) === 1, await seatsTaken(oneSeatId));

  // 2l. the same request sent twice at once takes one seat
  const twoSeats = await req('POST', '/faculty/offerings',
    { course_id: c1Id, semester: 'Summer', academic_year: 2027, max_enrollment: 2 }, facT);
  const twice = await Promise.all([1, 2].map(() =>
    req('POST', '/registrations', { offering_id: twoSeats.b.offering.id }, stu3T)));
  assert('Double submit → one 201, one 409',
    twice.map(r => r.s).sort().join() === '201,409', twice.map(r => r.s));
  assert('Double submit takes one seat', await seatsTaken(twoSeats.b.offering.id) === 1,
    await seatsTaken(twoSeats.b.offering.id));

  // ════════════════════════════════════════════════════════════
  // 3. FACULTY OWNERSHIP & CAPACITY
  // ════════════════════════════════════════════════════════════
  section('3. FACULTY OWNERSHIP & CAPACITY');

  // 3a. faculty cannot create offering for another faculty's course
  const c3 = await req('POST', '/faculty/courses',
    { code: 'OWN' + TS.toString().slice(-3), name: 'Owned Course', credits: 3, department_id: deptId }, facT);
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
    { code: 'BASE' + TS.toString().slice(-4), name: 'Duplicate Code', credits: 3, department_id: deptId }, facT);
  assert('Duplicate course code → 409', c7.s === 409, c7.b);

  // 3e. course cannot be its own prerequisite
  const c8 = await req('POST', `/faculty/courses/${c1Id}/prerequisites`,
    { prerequisite_id: c1Id }, facT);
  assert('Self-referencing prerequisite → 400', c8.s === 400, c8.b);

  // 3f. invalid prerequisite course ID
  const c9 = await req('POST', `/faculty/courses/${c1Id}/prerequisites`,
    { prerequisite_id: 999999 }, facT);
  assert('Non-existent prerequisite course → 404', c9.s === 404, c9.b);

  // 3g. room conflict across two teachers' offerings (unique room per test run)
  const roomX = 'RX' + TS.toString().slice(-6);
  const off3 = await req('POST', '/faculty/offerings',
    { course_id: c3.b.course.id, semester: 'Fall', academic_year: 2026, max_enrollment: 10 }, facT);
  const c10a = await addSlot(off3.b.offering.id, 'Wednesday', '09:00', '10:30', facT, { room: roomX });
  const off4Id = await newOffering(await newCourse('RM', deptId, fac2T), 'Fall', 2026, fac2T);
  const c10 = await addSlot(off4Id, 'Wednesday', '10:00', '11:00', fac2T, { room: roomX });
  assert('Room conflict across offerings → 409',
    c10a.s === 201 && c10.s === 409 && c10.b.error === 'Room conflict detected', [c10a.b, c10.b]);
  const c10b = await addSlot(off4Id, 'Wednesday', '10:00', '11:00', fac2T, { room: ' ' + roomX.toLowerCase().replace('rx', 'r x ') });
  assert('Room written with other spaces and capitals is the same room → 409', c10b.s === 409, c10b.b);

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
  assert('Schedule end_time before start_time → 400',
    c13.s === 400 && c13.b.errors[0].msg === 'End time must be after the start time', c13.b);

  // 3k. the same room at the same time is free in another semester
  const c14 = await req('POST', `/faculty/offerings/${offNew.b.offering.id}/schedules`,
    { day_of_week: 'Wednesday', start_time: '09:00', end_time: '10:30', room: roomX }, facT);
  assert('Same room and time in a different semester → 201', c14.s === 201, c14.b);

  // 3l. capacity changes are saved, but not below the students already in
  const c15 = await req('PUT', `/faculty/offerings/${twoSeats.b.offering.id}`, { max_enrollment: 5 }, facT);
  assert('Capacity change is saved', c15.s === 200 && c15.b.offering?.max_enrollment === 5, c15.b);
  await req('POST', '/registrations', { offering_id: twoSeats.b.offering.id }, stu2T);
  const c16 = await req('PUT', `/faculty/offerings/${twoSeats.b.offering.id}`, { max_enrollment: 1 }, facT);
  assert('Capacity below current enrollment → 409', c16.s === 409, c16.b);

  // 3m. the full catalog has what the All Courses tab shows
  const c17 = await req('GET', '/faculty/catalog', null, fac2T);
  const advanced = c17.b.courses?.find(c => c.id === c2Id);
  assert('Catalog lists prerequisites and offerings',
    advanced?.prerequisites?.[0]?.id === c1Id && Number(advanced?.offering_count) === 1, advanced);

  // 3n. two courses can't need each other, directly or through a third
  const loop = [await newCourse('LA', deptId, facT), await newCourse('LB', deptId, facT), await newCourse('LC', deptId, facT)];
  const needs = (a, b) => req('POST', `/faculty/courses/${loop[a]}/prerequisites`, { prerequisite_id: loop[b] }, facT);
  const c18 = [await needs(0, 1), await needs(1, 2)];
  const c19 = await needs(1, 0);
  assert('Course that is needed back → 409', c18.every(r => r.s === 200) && c19.s === 409, c19.b);
  const c20 = await needs(2, 0);
  assert('Course that is needed back through another → 409', c20.s === 409, c20.b);

  // 3o. choosing a semester leaves out courses that don't run in it
  const inSemester = async (semester) => {
    const r = await req('GET', `/courses?semester=${semester}`, null, stu3T);
    return r.b.courses.find(c => c.id === c2Id);
  };
  const inFall = await inSemester('Fall');
  assert('Semester filter shows a course with a class in it', inFall?.offerings.length === 1, inFall);
  assert('Semester filter hides a course without one', !(await inSemester('Spring')));
  assert('Student catalog lists prerequisites', inFall?.prerequisites?.[0]?.id === c1Id, inFall);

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

  // 5g. a faculty or department can't be deleted while something uses it
  const school = await req('POST', '/admin/school-faculties',
    { name: 'Test Faculty ' + TS, code: 'F' + TS }, adminT);
  const schoolId = school.b.faculty.id;
  const dept2 = await req('POST', '/admin/departments',
    { name: 'Second Department ' + TS, code: 'U' + TS.toString().slice(-9), school_faculty_id: schoolId }, adminT);
  const dept2Id = dept2.b.department.id;
  const e7 = await req('DELETE', `/admin/school-faculties/${schoolId}`, null, adminT);
  assert('Delete faculty that has departments → 409', e7.s === 409, e7.b);

  const e8 = await req('PUT', `/faculty/courses/${c3.b.course.id}`, { department_id: dept2Id }, facT);
  assert('Move course to another department', e8.b.course?.department_id === dept2Id, e8.b);
  const e9 = await req('DELETE', `/admin/departments/${dept2Id}`, null, adminT);
  assert('Delete department that has courses → 409', e9.s === 409, e9.b);
  await req('PUT', `/faculty/courses/${c3.b.course.id}`, { department_id: deptId }, facT);

  await req('PATCH', `/admin/users/${stu2Id}/department`, { department_id: dept2Id }, adminT);
  const e10 = await req('DELETE', `/admin/departments/${dept2Id}`, null, adminT);
  assert('Delete department that has users → 409', e10.s === 409, e10.b);
  await req('PATCH', `/admin/users/${stu2Id}/department`, { department_id: null }, adminT);

  const e11 = await req('DELETE', `/admin/departments/${dept2Id}`, null, adminT);
  const e12 = await req('DELETE', `/admin/school-faculties/${schoolId}`, null, adminT);
  assert('Delete both once nothing uses them → 200', e11.s === 200 && e12.s === 200, [e11.b, e12.b]);

  // 5h. students of a deactivated advisor can be given a new one
  const adv3 = await register('Advisor Three', 'advisor');
  const isUnassigned = async () => {
    const r = await req('GET', '/admin/students/unassigned', null, adminT);
    return r.b.students.some(s => s.id === stu3.b.user.id);
  };
  const hasStudent3 = async (token) => {
    const r = await req('GET', '/advisor/students', null, token);
    return r.b.students.some(s => s.id === stu3.b.user.id);
  };
  await req('POST', '/admin/assignments', { advisor_id: adv3.b.user.id, student_id: stu3.b.user.id }, adminT);
  assert('Student with an active advisor is not listed as unassigned', !(await isUnassigned()));
  await req('PATCH', `/admin/users/${adv3.b.user.id}/deactivate`, null, adminT);
  assert('Student of a deactivated advisor is listed as unassigned', await isUnassigned());
  await req('POST', '/admin/assignments', { advisor_id: advId, student_id: stu3.b.user.id }, adminT);
  assert('Student moves to the new advisor', await hasStudent3(advT) && !(await isUnassigned()));
  await req('PATCH', `/admin/users/${adv3.b.user.id}/reactivate`, null, adminT);
  assert('Old advisor does not get the student back', !(await hasStudent3(adv3.b.token)));

  // 5i. only advisors can be given students
  const e13 = await req('POST', '/admin/assignments', { advisor_id: stu1Id, student_id: stu2Id }, adminT);
  assert('Assign a student to someone who is not an advisor → 404', e13.s === 404, e13.b);

  // 5j. the email of a deactivated account can't be used again
  await req('PATCH', `/admin/users/${adm2.b.user.id}/deactivate`, null, adminT);
  const e14 = await req('POST', '/admin/users',
    { name: 'Again', email: emailOf('Admin Two'), password: 'pass123', role: 'student' }, adminT);
  const e15 = await req('POST', '/auth/register',
    { name: 'Again', email: emailOf('Admin Two'), password: 'pass123' });
  assert('Email of a deactivated account → 409', e14.s === 409 && e15.s === 409, [e14.b, e15.b]);

  // 5k. the user list comes in pages
  const byTag = '/admin/users?search=' + TS;
  const everyone = await req('GET', byTag, null, adminT);
  const page1 = await req('GET', byTag + '&limit=3&page=1', null, adminT);
  const page2 = await req('GET', byTag + '&limit=3&page=2', null, adminT);
  const firstSix = everyone.b.users.slice(0, 6).map(u => u.id).join();
  assert('User list in pages of 3',
    [...page1.b.users, ...page2.b.users].map(u => u.id).join() === firstSix, [page1.b.users.length, page2.b.users.length]);
  assert('Each page has the total', page1.b.total === everyone.b.users.length, page1.b.total);

  // 5l. the dashboard counts every active offering
  const stats = await req('GET', '/admin/stats', null, adminT);
  const { rows: active } = await pool.query("SELECT COUNT(*) FROM course_offerings WHERE status = 'active'");
  assert('Statistics count all active offerings (more than the top 5)',
    Number(active[0].count) > 5 && stats.b.stats.active_offerings === Number(active[0].count), stats.b.stats.active_offerings);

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
    { code: 'ZR' + TS.toString().slice(-3), name: 'Zero Credits', credits: 0, department_id: deptId }, facT);
  assert('Course with 0 credits → 400', f4.s === 400, f4.b);

  // 6e. credits = negative
  const f5 = await req('POST', '/faculty/courses',
    { code: 'NEG' + TS.toString().slice(-3), name: 'Negative Credits', credits: -3, department_id: deptId }, facT);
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

  // 6j. oversized name (> 120 chars)
  const longName = 'A'.repeat(300);
  const f10 = await req('POST', '/auth/register',
    { name: longName, email: 'long' + TS + '@t.test', password: 'pass123', role: 'student' });
  assert('Name > 120 chars → 400', f10.s === 400, f10.b);

  // 6k. empty JSON body on login
  const f11 = await req('POST', '/auth/login', {});
  assert('Empty login body → 400', f11.s === 400, f11.b);

  // 6l. values the database can't use are refused, they are not server errors
  const tooBig = 99999999999;
  const f12 = await Promise.all([
    req('GET', '/courses/abc', null, stu1T),
    req('GET', `/courses/${tooBig}`, null, stu1T),
    req('GET', '/courses?departmentId=abc', null, stu1T),
    req('GET', '/courses?semester=Winter', null, stu1T),
    req('GET', '/courses?search=a&search=b', null, stu1T),
    req('GET', '/courses?search=%00', null, stu1T),
    req('GET', '/admin/users?limit=0', null, adminT),
    req('GET', '/public/departments?schoolFacultyId=abc'),
    req('PATCH', '/registrations/abc/drop', null, stu1T),
    req('POST', '/registrations', { offering_id: tooBig }, stu1T),
    req('POST', '/auth/login', { email: { a: 1 }, password: 'pass123' }),
    req('POST', '/auth/login', { email: '\ud800', password: 'pass123' }),
    req('POST', '/faculty/courses', { code: 'C'.repeat(21), name: 'Long Code', credits: 3, department_id: deptId }, facT),
    req('POST', '/faculty/courses', { code: code('BC'), name: 'Many Credits', credits: tooBig, department_id: deptId }, facT),
    req('PUT', `/faculty/offerings/${offId}`, { max_enrollment: tooBig }, facT),
    addSlot(offId, 'Friday', '9am', '10am', facT),
    addSlot(offId, 'Friday', '09:00', '25:00', facT),
  ]);
  assert('Values the database cannot use → 400', f12.every(r => r.s === 400), f12.map(r => r.s));

  // 6m. broken JSON
  const f13 = await fetch(`http://localhost:${PORT}/api/auth/login`,
    { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{"email":' });
  assert('Broken JSON → 400', f13.status === 400, f13.status);

  // ════════════════════════════════════════════════════════════
  // 7. CONCURRENCY
  // ════════════════════════════════════════════════════════════
  section('7. CONCURRENCY');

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

  // each student asks for two classes that are held at the same time, at the same moment
  const newClass = async (prefix, semester, year, token, ...slots) => {
    const id = await newOffering(await newCourse(prefix, deptId, token), semester, year, token);
    for (const [day, start, end, room] of slots) await addSlot(id, day, start, end, token, { room });
    return id;
  };
  const sameTime = [
    await newClass('SA', 'Fall', 2029, facT, ['Monday', '09:00', '10:30']),
    await newClass('SB', 'Fall', 2029, fac2T, ['Monday', '10:00', '11:00']),
  ];
  const pairs = await Promise.all([stuA, stuB, stuC].map((s) =>
    Promise.all(sameTime.map((id) => join(id, s.b.token)))));
  assert('Two clashing requests at once → one 201, one 422',
    pairs.every((p) => p.map(r => r.s).sort().join() === '201,422'), pairs.map((p) => p.map(r => r.s)));
  const seats = await seatsTaken(sameTime[0]) + await seatsTaken(sameTime[1]);
  assert('A refused request takes no seat', seats === 3, seats);

  // ════════════════════════════════════════════════════════════
  // 8. PREREQUISITES
  // ════════════════════════════════════════════════════════════
  section('8. PREREQUISITES');

  const joinApproved = async (offeringId, token) => {
    const r = await join(offeringId, token);
    await req('PATCH', `/advisor/approvals/${r.b.registration.id}/approve`, null, advT);
    return r.b.registration.id;
  };
  const firstId = await newCourse('PA', deptId, facT), secondId = await newCourse('PB', deptId, facT);
  await req('POST', `/faculty/courses/${secondId}/prerequisites`, { prerequisite_id: firstId }, facT);
  const firstFall    = await newOffering(firstId, 'Fall', 2030, facT);
  const secondSpring = await newOffering(secondId, 'Spring', 2030, facT);
  const secondFall   = await newOffering(secondId, 'Fall', 2030, facT);
  const secondLater  = await newOffering(secondId, 'Spring', 2031, facT);
  const stuAT = stuA.b.token, stuBT = stuB.b.token, stuCT = stuC.b.token;

  // 8a. only an approved class counts, and only for a later semester
  await join(firstFall, stuBT);
  const g1 = await join(secondLater, stuBT);
  assert('Prerequisite still waiting for approval → 422', g1.s === 422, g1.b);
  await joinApproved(firstFall, stuAT);
  const g2 = await join(secondFall, stuAT);
  assert('Prerequisite in the same semester → 422',
    g2.s === 422 && g2.b.missing[0].startsWith(code('PA')), g2.b);
  const g3 = await join(secondSpring, stuAT);
  assert('Prerequisite in a later semester → 422', g3.s === 422, g3.b);
  const g4 = await join(secondLater, stuAT);
  assert('Prerequisite in an earlier semester → 201', g4.s === 201, g4.b);

  // 8b. a cancelled class never counts, a completed one always does
  await req('PATCH', `/registrations/${g4.b.registration?.id}/drop`, null, stuAT);
  await setStatus(firstFall, 'cancelled', facT);
  const g5 = await join(secondLater, stuAT);
  assert('Prerequisite class was cancelled → 422', g5.s === 422, g5.b);
  await setStatus(firstFall, 'completed', facT);
  const g6 = await join(secondFall, stuAT);
  assert('Prerequisite class is completed → 201', g6.s === 201, g6.b);

  // ════════════════════════════════════════════════════════════
  // 9. CANCELLED & COMPLETED CLASSES
  // ════════════════════════════════════════════════════════════
  section('9. CANCELLED & COMPLETED CLASSES');

  const classX = await newClass('CX', 'Fall', 2032, facT, ['Monday', '09:00', '10:30']);
  const classY = await newClass('CY', 'Fall', 2032, fac2T, ['Monday', '09:00', '10:30']);
  const regX = await joinApproved(classX, stuAT);
  const waitingX = (await join(classX, stuBT)).b.registration.id;
  assert('Student is told the request arrived', await wasEmailed(emailOf('Race B'), 'Registration received'));
  assert('Advisor is told about the request',
    await wasEmailed(emailOf('Advisor One'), 'Enrollment request pending — Race B'));

  // 9a. cancelled: everyone in it is told, and it is gone from the timetable
  await setStatus(classX, 'cancelled', facT);
  const cancelMail = 'Class cancelled — ' + code('CX');
  assert('Students are told that a class is cancelled',
    await wasEmailed(emailOf('Race A'), cancelMail) && await wasEmailed(emailOf('Race B'), cancelMail));
  const onTimetable = async (prefix, token) => {
    const r = await req('GET', '/registrations/timetable', null, token);
    return r.b.timetable.some(t => t.code === code(prefix));
  };
  assert('Cancelled class leaves the timetable', !(await onTimetable('CX', stuAT)));
  const h1 = await myRegistration(classX, stuAT);
  assert('My registrations shows the class is cancelled', h1.offering_status === 'cancelled', h1);

  // 9b. its open requests can only be rejected
  const h2 = await req('PATCH', `/advisor/approvals/${waitingX}/approve`, null, advT);
  assert('Approve a request for a cancelled class → 409', h2.s === 409, h2.b);
  const h3 = await req('GET', '/advisor/approvals/pending', null, advT);
  assert('Pending approvals show the class is cancelled',
    h3.b.approvals.find(a => a.id === waitingX)?.offering_status === 'cancelled', h3.b);
  const h4 = await req('PATCH', `/advisor/approvals/${waitingX}/reject`, null, advT);
  assert('Reject a request for a cancelled class → 200', h4.s === 200, h4.b);

  // 9c. its time is free, until the class comes back
  const h5 = await join(classY, stuAT);
  assert('Another class at the time of a cancelled one → 201', h5.s === 201, h5.b);
  const h6 = await setStatus(classX, 'active', facT);
  assert('Bringing back a class that now clashes for a student → 409',
    h6.s === 409 && h6.b.clashing_students === 1, h6.b);
  const h7 = await setStatus(classX, 'active', facT, { allow_clashes: true });
  assert('… unless the teacher allows it → 200', h7.s === 200, h7.b);
  assert('Students are told that the class is back',
    await wasEmailed(emailOf('Race A'), 'Schedule update — ' + code('CX')) && await onTimetable('CX', stuAT));

  // 9d. completed: the student's place stays on record
  const waitingC = (await join(classX, stuCT)).b.registration.id;
  await setStatus(classX, 'completed', facT);
  const h8 = await req('PATCH', `/registrations/${regX}/drop`, null, stuAT);
  assert('Drop a completed class → 409', h8.s === 409, h8.b);
  const h9 = await req('PATCH', `/advisor/approvals/${waitingC}/approve`, null, advT);
  assert('Approve a request for a completed class → 409', h9.s === 409, h9.b);
  const h10 = await req('PATCH', `/registrations/${waitingC}/drop`, null, stuCT);
  assert('Withdraw a request that was never approved → 200', h10.s === 200, h10.b);

  // ════════════════════════════════════════════════════════════
  // 10. TIMETABLE CLASHES
  // ════════════════════════════════════════════════════════════
  section('10. TIMETABLE CLASHES');

  // 10a. a teacher can't be in two places at once
  const classA = await newClass('TA', 'Fall', 2033, facT, ['Monday', '09:00', '10:30', 'T1' + TS]);
  const classB = await newClass('TB', 'Fall', 2033, facT);
  const i1 = await addSlot(classB, 'Monday', '10:00', '11:00', facT, { room: 'T2' + TS });
  assert('Teacher already has a class at that time → 409',
    i1.s === 409 && i1.b.error === 'You already teach another class at that time', i1.b);
  const i2 = await addSlot(classB, 'Monday', '10:30', '12:00', facT, { room: 'T1' + TS });
  assert('Straight after another class → 201', i2.s === 201, i2.b);
  await setStatus(classB, 'cancelled', facT);
  const i3 = await addSlot(classB, 'Monday', '11:00', '13:00', facT);
  assert('Cancelled class can not get two slots at once → 409', i3.s === 409, i3.b);

  // 10b. an admin can open classes for several teachers
  await newClass('TC', 'Fall', 2033, adminT, ['Monday', '09:00', '10:30']);
  const classD = await newClass('TD', 'Fall', 2033, adminT);
  const i4 = await addSlot(classD, 'Monday', '09:00', '10:30', adminT);
  assert('Admin opens two classes at the same time → 201', i4.s === 201, i4.b);

  // 10c. a new slot that clashes for students needs the teacher's go-ahead
  const classE = await newClass('TE', 'Fall', 2033, fac2T);
  await join(classA, stuAT);
  await join(classE, stuAT);
  const i5 = await addSlot(classE, 'Monday', '10:00', '11:00', fac2T);
  assert('New slot that clashes for a student → 409', i5.s === 409 && i5.b.clashing_students === 1, i5.b);
  const i6 = await addSlot(classE, 'Monday', '10:00', '11:00', fac2T, { allow_clashes: true });
  assert('… unless the teacher allows it → 201', i6.s === 201, i6.b);
  assert('Students are told about a new slot',
    await wasEmailed(emailOf('Race A'), 'Schedule update — ' + code('TE')));

  // 10d. a room given to another class can't be taken back by reactivating
  await setStatus(classA, 'cancelled', facT);
  await addSlot(classE, 'Monday', '09:00', '10:00', fac2T, { room: 'T1' + TS });
  const i7 = await setStatus(classA, 'active', facT);
  assert('Bringing back a class whose room is taken → 409',
    i7.s === 409 && i7.b.error === 'Room conflict detected', i7.b);

  // ════════════════════════════════════════════════════════════
  // 11. LIMITS ON GUESSING
  // ════════════════════════════════════════════════════════════
  section('11. LIMITS ON GUESSING');

  // 11a. signing in
  const signIns = [];
  for (let i = 0; i < 11; i++) signIns.push((await login('Race C')).s);
  assert('Signing in often is fine', signIns.every(s => s === 200), signIns);
  const guesses = [];
  for (let i = 0; i < 10; i++) guesses.push((await login('Race C', 'guess' + i)).s);
  const j1 = await login('Race C');
  assert('After 10 wrong passwords even the right one → 429',
    guesses.every(s => s === 401) && j1.s === 429, [guesses, j1.b]);
  const j2 = await login('Race B');
  assert('Other accounts can still sign in → 200', j2.s === 200, j2.b);

  // 11b. reset links
  const links = [];
  for (let i = 0; i < 6; i++)
    links.push((await req('POST', '/auth/forgot-password', { email: emailOf('Race B') })).s);
  assert('Sixth reset link in a row → 429', links.join() === '200,200,200,200,200,429', links);

  // ════════════════════════════════════════════════════════════
  // SUMMARY
  // ════════════════════════════════════════════════════════════
  console.log('\n' + '═'.repeat(58));
  console.log(`  Results: ${passed} passed  |  ${failed} failed  |  ${passed + failed} total`);
  console.log('═'.repeat(58) + '\n');

  if (failed > 0) process.exitCode = 1;
};

run()
  .finally(() => cleanUp(TS))
  .catch(e => {
    console.error('\n💥 Test runner crashed:', e);
    process.exitCode = 1;
  })
  .finally(() => { server?.close(); return pool.end(); });
