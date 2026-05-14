require('dotenv').config({ path: require('path').join(__dirname, '../.env') });
const pool = require('../src/config/db');

const run = async () => {
  await pool.query('SELECT NOW()');
  const ts = Date.now();
  const bcrypt = require('bcryptjs');
  const hash = await bcrypt.hash('pass123', 10);

  // seed
  const fac = await pool.query(
    'INSERT INTO users (name,email,password,role) VALUES ($1,$2,$3,$4) RETURNING id',
    ['FacDbg', ts + 'f@t.test', hash, 'faculty']
  );
  const stu = await pool.query(
    'INSERT INTO users (name,email,password,role) VALUES ($1,$2,$3,$4) RETURNING id',
    ['StuDbg', ts + 's@t.test', hash, 'student']
  );
  const facId = fac.rows[0].id, stuId = stu.rows[0].id;

  const crs = await pool.query(
    'INSERT INTO courses (code,name,credits,created_by) VALUES ($1,$2,$3,$4) RETURNING id',
    ['DBG' + ts.toString().slice(-4), 'Debug Course', 3, facId]
  );
  const cId = crs.rows[0].id;

  const offA = await pool.query(
    'INSERT INTO course_offerings (course_id,faculty_id,semester,academic_year,max_enrollment) VALUES ($1,$2,$3,$4,$5) RETURNING id',
    [cId, facId, 'Fall', 2026, 10]
  );
  const offB = await pool.query(
    'INSERT INTO course_offerings (course_id,faculty_id,semester,academic_year,max_enrollment) VALUES ($1,$2,$3,$4,$5) RETURNING id',
    [cId, facId, 'Fall', 2026, 10]
  );
  const offAId = offA.rows[0].id, offBId = offB.rows[0].id;

  await pool.query(
    'INSERT INTO schedules (offering_id,day_of_week,start_time,end_time) VALUES ($1,$2,$3,$4)',
    [offAId, 'Tuesday', '09:00', '10:30']
  );
  await pool.query(
    'INSERT INTO schedules (offering_id,day_of_week,start_time,end_time) VALUES ($1,$2,$3,$4)',
    [offBId, 'Tuesday', '09:30', '11:00']
  );

  // register stu for offA
  await pool.query(
    'INSERT INTO registrations (student_id,offering_id,status) VALUES ($1,$2,$3)',
    [stuId, offAId, 'pending']
  );

  // verify data
  const scheds = await pool.query(
    'SELECT id, offering_id, day_of_week, start_time::text, end_time::text FROM schedules WHERE offering_id IN ($1,$2)',
    [offAId, offBId]
  );
  console.log('\nSchedules in DB:');
  scheds.rows.forEach(r => console.log(' ', JSON.stringify(r)));

  const regs = await pool.query(
    'SELECT id, student_id, offering_id, status FROM registrations WHERE student_id = $1',
    [stuId]
  );
  console.log('\nRegistrations in DB:');
  regs.rows.forEach(r => console.log(' ', JSON.stringify(r)));

  // time comparison sanity check
  const tc = await pool.query(
    "SELECT '09:30'::time < '10:30'::time AS left_ok, '11:00'::time > '09:00'::time AS right_ok"
  );
  console.log('\nTime comparison (both should be true):', tc.rows[0]);

  // run the conflict check SQL
  const conflict = await pool.query(
    `SELECT
       ns.day_of_week, ns.start_time::text, ns.end_time::text,
       c.code, es.offering_id AS existing_off, ns.offering_id AS new_off,
       r.student_id, r.status
     FROM schedules es
     JOIN schedules ns ON ns.offering_id = $2
       AND ns.day_of_week = es.day_of_week
       AND ns.start_time  < es.end_time
       AND ns.end_time    > es.start_time
     JOIN registrations r ON r.offering_id = es.offering_id
     JOIN course_offerings co ON co.id = r.offering_id
     JOIN courses c ON c.id = co.course_id
     WHERE r.student_id = $1
       AND r.status IN ('pending','approved')`,
    [stuId, offBId]
  );
  console.log('\nConflict check rows returned:', conflict.rows.length);
  if (conflict.rows.length > 0) {
    console.log('✅ Conflict correctly detected:', JSON.stringify(conflict.rows[0]));
  } else {
    console.log('❌ No conflict detected — investigating...');

    // check step by step
    const step1 = await pool.query(
      'SELECT id, offering_id, day_of_week, start_time::text, end_time::text FROM schedules WHERE offering_id = $1',
      [offBId]
    );
    console.log('offB schedules:', step1.rows);

    const step2 = await pool.query(
      'SELECT r.id, r.student_id, r.offering_id, r.status, s.day_of_week, s.start_time::text, s.end_time::text FROM registrations r JOIN schedules s ON s.offering_id = r.offering_id WHERE r.student_id = $1 AND r.status IN (\'pending\',\'approved\')',
      [stuId]
    );
    console.log('stu existing reg+schedules:', step2.rows);
  }

  // cleanup
  await pool.query('DELETE FROM users WHERE id IN ($1,$2)', [facId, stuId]);
  await pool.end();
};

run().catch(e => { console.error(e.message); pool.end(); });
