const pool = require('../config/db');

const findDuplicate = async (studentId, offeringId) => {
  const { rows } = await pool.query(
    `SELECT id, status FROM registrations
     WHERE student_id = $1 AND offering_id = $2
       AND status != 'dropped'`,
    [studentId, offeringId]
  );
  return rows[0] || null;
};

const getMissingPrerequisites = async (courseId, studentId) => {
  const { rows } = await pool.query(
    `SELECT cp.prerequisite_id, c.name, c.code
     FROM course_prerequisites cp
     JOIN courses c ON c.id = cp.prerequisite_id
     WHERE cp.course_id = $1
       AND cp.prerequisite_id NOT IN (
         SELECT co.course_id
         FROM registrations r
         JOIN course_offerings co ON co.id = r.offering_id
         WHERE r.student_id = $2 AND r.status = 'approved'
       )`,
    [courseId, studentId]
  );
  return rows;
};

const getConflictingSchedules = async (studentId, offeringId) => {
  const { rows } = await pool.query(
    `SELECT
       ns.day_of_week, ns.start_time, ns.end_time,
       c.name AS course_name, c.code AS course_code
     FROM schedules es
     JOIN schedules ns ON ns.offering_id = $2
       AND ns.day_of_week = es.day_of_week
       AND ns.start_time  < es.end_time
       AND ns.end_time    > es.start_time
     JOIN registrations r  ON r.offering_id  = es.offering_id
     JOIN course_offerings co ON co.id = r.offering_id
     JOIN courses c ON c.id = co.course_id
     WHERE r.student_id = $1
       AND r.status IN ('pending','approved')`,
    [studentId, offeringId]
  );
  return rows;
};

const create = async (studentId, offeringId, client = pool) => {
  const { rows } = await client.query(
    `INSERT INTO registrations (student_id, offering_id, status)
     VALUES ($1, $2, 'pending')
     RETURNING *`,
    [studentId, offeringId]
  );
  return rows[0];
};

// Atomic: increments only if a seat is free. Returns the offering row or null if full.
const claimSeat = async (offeringId, client) => {
  const { rows } = await client.query(
    `UPDATE course_offerings
     SET current_enrollment = current_enrollment + 1
     WHERE id = $1
       AND current_enrollment < max_enrollment
       AND status = 'active'
     RETURNING id, current_enrollment, max_enrollment`,
    [offeringId]
  );
  return rows[0] || null;
};

const incrementEnrollment = async (offeringId, client = pool) => {
  await client.query(
    'UPDATE course_offerings SET current_enrollment = current_enrollment + 1 WHERE id = $1',
    [offeringId]
  );
};

const decrementEnrollment = async (offeringId, client = pool) => {
  await client.query(
    'UPDATE course_offerings SET current_enrollment = GREATEST(current_enrollment - 1, 0) WHERE id = $1',
    [offeringId]
  );
};

const getMyRegistrations = async (studentId) => {
  const { rows } = await pool.query(
    `SELECT
       r.id, r.status, r.registered_at,
       c.id AS course_id, c.code, c.name, c.credits,
       co.id AS offering_id, co.semester, co.academic_year,
       u.name AS faculty,
       COALESCE(
         json_agg(json_build_object(
           'day',        s.day_of_week,
           'start_time', s.start_time,
           'end_time',   s.end_time,
           'room',       s.room
         )) FILTER (WHERE s.id IS NOT NULL),
         '[]'::json
       ) AS schedules
     FROM registrations r
     JOIN course_offerings co ON co.id = r.offering_id
     JOIN courses c ON c.id = co.course_id
     LEFT JOIN users u ON u.id = co.faculty_id
     LEFT JOIN schedules s ON s.offering_id = co.id
     WHERE r.student_id = $1
     GROUP BY r.id, c.id, co.id, u.name
     ORDER BY r.registered_at DESC`,
    [studentId]
  );
  return rows;
};

const getTimetable = async (studentId) => {
  const { rows } = await pool.query(
    `SELECT
       r.id, r.status,
       c.code, c.name, c.credits,
       co.semester, co.academic_year,
       u.name AS faculty,
       COALESCE(
         json_agg(json_build_object(
           'day',        s.day_of_week,
           'start_time', s.start_time,
           'end_time',   s.end_time,
           'room',       s.room
         )) FILTER (WHERE s.id IS NOT NULL),
         '[]'::json
       ) AS schedules
     FROM registrations r
     JOIN course_offerings co ON co.id = r.offering_id
     JOIN courses c ON c.id = co.course_id
     LEFT JOIN users u ON u.id = co.faculty_id
     LEFT JOIN schedules s ON s.offering_id = co.id
     WHERE r.student_id = $1
       AND r.status IN ('pending','approved')
     GROUP BY r.id, c.code, c.name, c.credits, co.semester, co.academic_year, u.name
     ORDER BY c.code`,
    [studentId]
  );
  return rows;
};

const drop = async (registrationId, studentId) => {
  const { rows } = await pool.query(
    `UPDATE registrations
     SET status = 'dropped'
     WHERE id = $1 AND student_id = $2
       AND status IN ('pending','approved')
     RETURNING *`,
    [registrationId, studentId]
  );
  return rows[0] || null;
};

module.exports = {
  findDuplicate,
  getMissingPrerequisites,
  getConflictingSchedules,
  create,
  claimSeat,
  incrementEnrollment,
  decrementEnrollment,
  getMyRegistrations,
  getTimetable,
  drop,
};
