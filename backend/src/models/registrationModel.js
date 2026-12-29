const pool = require('../config/db');

// Puts terms in calendar order: Spring, Summer, Fall
const termRank = (offering) =>
  `(${offering}.academic_year * 3
     + array_position(ARRAY['Spring','Summer','Fall'], ${offering}.semester::text))`;

const findDuplicate = async (studentId, offeringId, client = pool) => {
  const { rows } = await client.query(
    `SELECT id, status FROM registrations
     WHERE student_id = $1 AND offering_id = $2
       AND status IN ('pending','approved')`,
    [studentId, offeringId]
  );
  return rows[0] || null;
};

// A prerequisite counts once its class is completed, or if the class runs in an
// earlier term than the wanted one. A cancelled class never counts.
const getMissingPrerequisites = async (studentId, offeringId, client = pool) => {
  const { rows } = await client.query(
    `SELECT cp.prerequisite_id, c.name, c.code
     FROM course_offerings wanted
     JOIN course_prerequisites cp ON cp.course_id = wanted.course_id
     JOIN courses c ON c.id = cp.prerequisite_id
     WHERE wanted.id = $2
       AND NOT EXISTS (
         SELECT 1
         FROM registrations r
         JOIN course_offerings co ON co.id = r.offering_id
         WHERE r.student_id = $1 AND r.status = 'approved'
           AND co.course_id = cp.prerequisite_id
           AND (co.status = 'completed'
                OR (co.status = 'active' AND ${termRank('co')} < ${termRank('wanted')}))
       )`,
    [studentId, offeringId]
  );
  return rows;
};

// Two classes only clash if both are active in the same semester of the same year
const getConflictingSchedules = async (studentId, offeringId, client = pool) => {
  const { rows } = await client.query(
    `SELECT
       ns.day_of_week, ns.start_time, ns.end_time,
       c.name AS course_name, c.code AS course_code
     FROM schedules es
     JOIN schedules ns ON ns.offering_id = $2
       AND ns.day_of_week = es.day_of_week
       AND ns.start_time  < es.end_time
       AND ns.end_time    > es.start_time
     JOIN course_offerings wanted ON wanted.id = ns.offering_id
     JOIN registrations r  ON r.offering_id  = es.offering_id
     JOIN course_offerings co ON co.id = r.offering_id
       AND co.semester      = wanted.semester
       AND co.academic_year = wanted.academic_year
       AND co.status        = 'active'
     JOIN courses c ON c.id = co.course_id
     WHERE r.student_id = $1
       AND r.status IN ('pending','approved')`,
    [studentId, offeringId]
  );
  return rows;
};

// A student has one row per offering, so registering again after a drop or a
// rejection reopens that row. Returns null if it is already pending or approved.
const create = async (studentId, offeringId, client = pool) => {
  const { rows } = await client.query(
    `INSERT INTO registrations (student_id, offering_id, status)
     VALUES ($1, $2, 'pending')
     ON CONFLICT (student_id, offering_id) DO UPDATE
       SET status = 'pending', registered_at = NOW(), rejection_reason = NULL
       WHERE registrations.status IN ('dropped','rejected')
     RETURNING *`,
    [studentId, offeringId]
  );
  return rows[0] || null;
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
       r.id, r.status, r.registered_at, r.rejection_reason,
       c.id AS course_id, c.code, c.name, c.credits,
       co.id AS offering_id, co.semester, co.academic_year,
       co.status AS offering_status,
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
       AND co.status <> 'cancelled'
     GROUP BY r.id, c.code, c.name, c.credits, co.semester, co.academic_year, u.name
     ORDER BY c.code`,
    [studentId]
  );
  return rows;
};

// An approved place in a completed class is the student's record, so it stays
const drop = async (registrationId, studentId) => {
  const { rows } = await pool.query(
    `UPDATE registrations r
     SET status = 'dropped'
     FROM course_offerings co
     WHERE r.id = $1 AND r.student_id = $2
       AND co.id = r.offering_id
       AND (r.status = 'pending' OR (r.status = 'approved' AND co.status <> 'completed'))
     RETURNING r.*`,
    [registrationId, studentId]
  );
  return rows[0] || null;
};

const isCompleted = async (registrationId, studentId) => {
  const { rows } = await pool.query(
    `SELECT 1
     FROM registrations r
     JOIN course_offerings co ON co.id = r.offering_id
     WHERE r.id = $1 AND r.student_id = $2
       AND r.status = 'approved' AND co.status = 'completed'`,
    [registrationId, studentId]
  );
  return rows.length > 0;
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
  isCompleted,
};
