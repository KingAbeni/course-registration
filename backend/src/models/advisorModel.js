const pool = require('../config/db');

// ── Assigned students ─────────────────────────────────────────────────────────

const getAssignedStudents = async (advisorId, search = null) => {
  const { rows } = await pool.query(
    `SELECT
       u.id, u.name, u.email, u.is_active, u.created_at,
       COUNT(r.id) FILTER (WHERE r.status = 'pending')  AS pending_count,
       COUNT(r.id) FILTER (WHERE r.status = 'approved') AS approved_count,
       COUNT(r.id)                                       AS total_registrations
     FROM advisor_students ads
     JOIN users u ON u.id = ads.student_id
     LEFT JOIN registrations r ON r.student_id = u.id
     WHERE ads.advisor_id = $1
       AND ($2::text IS NULL
            OR u.name  ILIKE '%' || $2 || '%'
            OR u.email ILIKE '%' || $2 || '%')
     GROUP BY u.id
     ORDER BY u.name`,
    [advisorId, search || null]
  );
  return rows;
};

const assignStudent = async (advisorId, studentId) => {
  await pool.query(
    `INSERT INTO advisor_students (advisor_id, student_id)
     VALUES ($1, $2) ON CONFLICT DO NOTHING`,
    [advisorId, studentId]
  );
};

const unassignStudent = async (advisorId, studentId) => {
  const { rowCount } = await pool.query(
    `DELETE FROM advisor_students
     WHERE advisor_id = $1 AND student_id = $2`,
    [advisorId, studentId]
  );
  return rowCount > 0;
};

const isStudentAssigned = async (advisorId, studentId) => {
  const { rows } = await pool.query(
    `SELECT 1 FROM advisor_students
     WHERE advisor_id = $1 AND student_id = $2`,
    [advisorId, studentId]
  );
  return rows.length > 0;
};

const getStudentHistory = async (studentId, advisorId) => {
  // verify advisor owns this student first
  const assigned = await isStudentAssigned(advisorId, studentId);
  if (!assigned) return null;

  const { rows } = await pool.query(
    `SELECT
       r.id, r.status, r.registered_at, r.updated_at,
       c.code, c.name AS course_name, c.credits,
       co.semester, co.academic_year,
       u.name AS faculty,
       COALESCE(
         json_agg(json_build_object(
           'day', s.day_of_week,
           'start_time', s.start_time,
           'end_time',   s.end_time,
           'room',       s.room
         )) FILTER (WHERE s.id IS NOT NULL), '[]'::json
       ) AS schedules
     FROM registrations r
     JOIN course_offerings co ON co.id = r.offering_id
     JOIN courses c ON c.id = co.course_id
     LEFT JOIN users u ON u.id = co.faculty_id
     LEFT JOIN schedules s ON s.offering_id = co.id
     WHERE r.student_id = $1
     GROUP BY r.id, c.code, c.name, c.credits, co.semester, co.academic_year, u.name
     ORDER BY r.registered_at DESC`,
    [studentId]
  );
  return rows;
};

// ── Pending approvals ─────────────────────────────────────────────────────────

const getPendingApprovals = async (advisorId) => {
  const { rows } = await pool.query(
    `SELECT
       r.id, r.status, r.registered_at,
       u.id AS student_id, u.name AS student_name, u.email AS student_email,
       c.code, c.name AS course_name, c.credits,
       co.semester, co.academic_year,
       f.name AS faculty,
       COALESCE(
         json_agg(json_build_object(
           'day',        s.day_of_week,
           'start_time', s.start_time,
           'end_time',   s.end_time,
           'room',       s.room
         )) FILTER (WHERE s.id IS NOT NULL), '[]'::json
       ) AS schedules
     FROM registrations r
     JOIN advisor_students ads ON ads.student_id = r.student_id
                               AND ads.advisor_id = $1
     JOIN users u ON u.id = r.student_id
     JOIN course_offerings co ON co.id = r.offering_id
     JOIN courses c ON c.id = co.course_id
     LEFT JOIN users f ON f.id = co.faculty_id
     LEFT JOIN schedules s ON s.offering_id = co.id
     WHERE r.status = 'pending'
     GROUP BY r.id, u.id, c.code, c.name, c.credits, co.semester, co.academic_year, f.name
     ORDER BY r.registered_at ASC`,
    [advisorId]
  );
  return rows;
};

const getAllApprovals = async (advisorId) => {
  const { rows } = await pool.query(
    `SELECT
       r.id, r.status, r.registered_at, r.updated_at,
       u.name AS student_name, u.email AS student_email,
       c.code, c.name AS course_name,
       co.semester, co.academic_year
     FROM registrations r
     JOIN advisor_students ads ON ads.student_id = r.student_id
                               AND ads.advisor_id = $1
     JOIN users u ON u.id = r.student_id
     JOIN course_offerings co ON co.id = r.offering_id
     JOIN courses c ON c.id = co.course_id
     ORDER BY r.updated_at DESC`,
    [advisorId]
  );
  return rows;
};

const setRegistrationStatus = async (registrationId, advisorId, status) => {
  // ensure the student belongs to this advisor
  const { rows } = await pool.query(
    `UPDATE registrations r
     SET status = $3
     FROM advisor_students ads
     WHERE r.id = $1
       AND r.student_id = ads.student_id
       AND ads.advisor_id = $2
       AND r.status = 'pending'
     RETURNING r.*, (
       SELECT u.email FROM users u WHERE u.id = r.student_id
     ) AS student_email,
     (SELECT u.name FROM users u WHERE u.id = r.student_id) AS student_name`,
    [registrationId, advisorId, status]
  );
  return rows[0] || null;
};

module.exports = {
  getAssignedStudents, assignStudent, unassignStudent,
  isStudentAssigned, getStudentHistory,
  getPendingApprovals, getAllApprovals, setRegistrationStatus,
};
