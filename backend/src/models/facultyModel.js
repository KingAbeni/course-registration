const pool = require('../config/db');
const { inTransaction } = require('../config/transaction');

// ── Courses ──────────────────────────────────────────────────────────────────

const createCourse = async ({ code, name, description, credits, departmentId, createdBy }) => {
  const { rows } = await pool.query(
    `INSERT INTO courses (code, name, description, credits, department_id, created_by)
     VALUES ($1, $2, $3, $4, $5, $6)
     RETURNING *`,
    [code, name, description || null, credits, departmentId || null, createdBy]
  );
  return rows[0];
};

const getMyCourses = async (facultyId) => {
  const { rows } = await pool.query(
    `SELECT
       c.id, c.code, c.name, c.description, c.credits, c.created_at,
       d.name AS department,
       COALESCE(
         json_agg(DISTINCT jsonb_build_object(
           'id', pr.id, 'code', pr.code, 'name', pr.name
         )) FILTER (WHERE pr.id IS NOT NULL), '[]'::json
       ) AS prerequisites,
       COUNT(DISTINCT co.id) AS offering_count
     FROM courses c
     LEFT JOIN departments d ON d.id = c.department_id
     LEFT JOIN course_prerequisites cp ON cp.course_id = c.id
     LEFT JOIN courses pr ON pr.id = cp.prerequisite_id
     LEFT JOIN course_offerings co ON co.course_id = c.id
     WHERE c.created_by = $1
     GROUP BY c.id, d.name
     ORDER BY c.code`,
    [facultyId]
  );
  return rows;
};

const getCourseByIdForFaculty = async (courseId, facultyId) => {
  const { rows } = await pool.query(
    `SELECT
       c.id, c.code, c.name, c.description, c.credits,
       d.name AS department, d.id AS department_id,
       COALESCE(
         json_agg(DISTINCT jsonb_build_object(
           'id', pr.id, 'code', pr.code, 'name', pr.name
         )) FILTER (WHERE pr.id IS NOT NULL), '[]'::json
       ) AS prerequisites,
       COALESCE(
         json_agg(DISTINCT jsonb_build_object(
           'id', co.id, 'semester', co.semester,
           'academic_year', co.academic_year,
           'max_enrollment', co.max_enrollment,
           'current_enrollment', co.current_enrollment,
           'status', co.status
         )) FILTER (WHERE co.id IS NOT NULL), '[]'::json
       ) AS offerings
     FROM courses c
     LEFT JOIN departments d ON d.id = c.department_id
     LEFT JOIN course_prerequisites cp ON cp.course_id = c.id
     LEFT JOIN courses pr ON pr.id = cp.prerequisite_id
     LEFT JOIN course_offerings co ON co.course_id = c.id
     WHERE c.id = $1 AND c.created_by = $2
     GROUP BY c.id, d.name, d.id`,
    [courseId, facultyId]
  );
  return rows[0] || null;
};

const updateCourse = async (courseId, facultyId, { name, description, credits, departmentId }) => {
  const { rows } = await pool.query(
    `UPDATE courses
     SET name          = COALESCE($3, name),
         description   = COALESCE($4, description),
         credits       = COALESCE($5, credits),
         department_id = COALESCE($6, department_id)
     WHERE id = $1 AND created_by = $2
     RETURNING *`,
    [courseId, facultyId, name, description, credits, departmentId]
  );
  return rows[0] || null;
};

// ── Prerequisites ─────────────────────────────────────────────────────────────

// Returns false, and adds nothing, if the prerequisite itself needs this course
// (directly or through other courses), because then neither could be taken first
const addPrerequisite = (courseId, prerequisiteId) => inTransaction(async (client) => {
  // one at a time, so two halves of a loop can't be added at the same moment
  await client.query('LOCK TABLE course_prerequisites IN SHARE ROW EXCLUSIVE MODE');
  const { rows } = await client.query(
    `WITH RECURSIVE needed AS (
       SELECT prerequisite_id FROM course_prerequisites WHERE course_id = $2
       UNION
       SELECT cp.prerequisite_id
       FROM course_prerequisites cp
       JOIN needed ON needed.prerequisite_id = cp.course_id
     )
     SELECT 1 FROM needed WHERE prerequisite_id = $1`,
    [courseId, prerequisiteId]
  );
  if (rows.length > 0) return false;

  await client.query(
    `INSERT INTO course_prerequisites (course_id, prerequisite_id)
     VALUES ($1, $2) ON CONFLICT DO NOTHING`,
    [courseId, prerequisiteId]
  );
  return true;
});

const removePrerequisite = async (courseId, prerequisiteId) => {
  const { rowCount } = await pool.query(
    `DELETE FROM course_prerequisites
     WHERE course_id = $1 AND prerequisite_id = $2`,
    [courseId, prerequisiteId]
  );
  return rowCount > 0;
};

// ── Offerings ─────────────────────────────────────────────────────────────────

const createOffering = async ({ courseId, facultyId, semester, academicYear, maxEnrollment }) => {
  const { rows } = await pool.query(
    `INSERT INTO course_offerings
       (course_id, faculty_id, semester, academic_year, max_enrollment)
     VALUES ($1, $2, $3, $4, $5)
     RETURNING *`,
    [courseId, facultyId, semester, academicYear, maxEnrollment]
  );
  return rows[0];
};

const getMyOfferings = async (facultyId) => {
  const { rows } = await pool.query(
    `SELECT
       co.id, co.semester, co.academic_year, co.max_enrollment,
       co.current_enrollment, co.status, co.created_at,
       c.id AS course_id, c.code, c.name, c.credits,
       COALESCE(
         json_agg(json_build_object(
           'id', s.id, 'day', s.day_of_week,
           'start_time', s.start_time, 'end_time', s.end_time, 'room', s.room
         )) FILTER (WHERE s.id IS NOT NULL), '[]'::json
       ) AS schedules
     FROM course_offerings co
     JOIN courses c ON c.id = co.course_id
     LEFT JOIN schedules s ON s.offering_id = co.id
     WHERE co.faculty_id = $1
     GROUP BY co.id, c.id
     ORDER BY co.academic_year DESC, co.semester, c.code`,
    [facultyId]
  );
  return rows;
};

const getOfferingForFaculty = async (offeringId, facultyId, client = pool) => {
  const { rows } = await client.query(
    `SELECT co.*, c.name AS course_name, c.code AS course_code
     FROM course_offerings co
     JOIN courses c ON c.id = co.course_id
     WHERE co.id = $1 AND co.faculty_id = $2`,
    [offeringId, facultyId]
  );
  return rows[0] || null;
};

// Returns null if this isn't the faculty member's offering, or if the new
// capacity is below the number of students already enrolled.
const updateOffering = async (offeringId, facultyId, { maxEnrollment, status }, client = pool) => {
  const { rows } = await client.query(
    `UPDATE course_offerings
     SET max_enrollment = COALESCE($3, max_enrollment),
         status         = COALESCE($4, status)
     WHERE id = $1 AND faculty_id = $2
       AND ($3::int IS NULL OR $3 >= current_enrollment)
     RETURNING *`,
    [offeringId, facultyId, maxEnrollment || null, status || null]
  );
  return rows[0] || null;
};

// ── Schedules ─────────────────────────────────────────────────────────────────

// Timetable changes run one at a time, and nobody can join this class meanwhile, so
// a time that was free when it was checked is still free when it is used
const lockTimetable = async (offeringId, client) => {
  await client.query('LOCK TABLE schedules IN SHARE ROW EXCLUSIVE MODE');
  await client.query('SELECT 1 FROM course_offerings WHERE id = $1 FOR NO KEY UPDATE', [offeringId]);
};

// Every class held at that time in the same semester and year as this offering: the
// active ones, and this offering's own other slots even while it isn't active.
// A slot that is already saved has an id, and isn't compared with itself.
const getClassesAt = async (offeringId, { id = null, day_of_week, start_time, end_time }, client) => {
  const { rows } = await client.query(
    `SELECT s.day_of_week, s.start_time, s.end_time, s.room,
            co.id AS offering_id, co.faculty_id, c.code, c.name
     FROM schedules s
     JOIN course_offerings co ON co.id = s.offering_id
     JOIN course_offerings wanted ON wanted.id = $1
       AND wanted.semester      = co.semester
       AND wanted.academic_year = co.academic_year
     JOIN courses c ON c.id = co.course_id
     WHERE s.day_of_week = $2
       AND s.start_time  < $4
       AND s.end_time    > $3
       AND (co.status = 'active' OR co.id = $1)
       AND s.id IS DISTINCT FROM $5`,
    [offeringId, day_of_week, start_time, end_time, id]
  );
  return rows;
};

// How many of an offering's students are also in one of the other offerings
const countSharedStudents = async (offeringId, otherIds, client) => {
  const { rows } = await client.query(
    `SELECT COUNT(DISTINCT r.student_id)::int AS students
     FROM registrations r
     JOIN registrations other ON other.student_id = r.student_id
       AND other.offering_id = ANY($2)
       AND other.status IN ('pending','approved')
     WHERE r.offering_id = $1 AND r.status IN ('pending','approved')`,
    [offeringId, otherIds]
  );
  return rows[0].students;
};

const addSchedule = async ({ offeringId, dayOfWeek, startTime, endTime, room }, client = pool) => {
  const { rows } = await client.query(
    `INSERT INTO schedules (offering_id, day_of_week, start_time, end_time, room)
     VALUES ($1, $2, $3, $4, $5)
     RETURNING *`,
    [offeringId, dayOfWeek, startTime, endTime, room || null]
  );
  return rows[0];
};

const deleteSchedule = async (scheduleId, facultyId) => {
  const { rows } = await pool.query(
    `DELETE FROM schedules s
     USING course_offerings co
     WHERE s.id = $1 AND s.offering_id = co.id AND co.faculty_id = $2
     RETURNING s.*`,
    [scheduleId, facultyId]
  );
  return rows[0] || null;
};

// ── Catalog (every course, or one department's) ──────────────────────────────

const getCatalog = async (departmentId = null) => {
  const { rows } = await pool.query(
    `SELECT
       c.id, c.code, c.name, c.description, c.credits, c.created_by,
       d.name AS department,
       COALESCE(
         json_agg(DISTINCT jsonb_build_object(
           'id', pr.id, 'code', pr.code, 'name', pr.name
         )) FILTER (WHERE pr.id IS NOT NULL), '[]'::json
       ) AS prerequisites,
       COUNT(DISTINCT co.id) AS offering_count
     FROM courses c
     LEFT JOIN departments d ON d.id = c.department_id
     LEFT JOIN course_prerequisites cp ON cp.course_id = c.id
     LEFT JOIN courses pr ON pr.id = cp.prerequisite_id
     LEFT JOIN course_offerings co ON co.course_id = c.id
     WHERE ($1::int IS NULL OR c.department_id = $1)
     GROUP BY c.id, d.name
     ORDER BY c.code`,
    [departmentId]
  );
  return rows;
};

const getAllCourses = async () => getCatalog();

const getDepartmentCourses = async (departmentId) =>
  departmentId ? getCatalog(departmentId) : [];

module.exports = {
  createCourse, getMyCourses, getCourseByIdForFaculty, updateCourse,
  addPrerequisite, removePrerequisite,
  createOffering, getMyOfferings, getOfferingForFaculty, updateOffering,
  lockTimetable, getClassesAt, countSharedStudents, addSchedule, deleteSchedule,
  getAllCourses, getDepartmentCourses,
};
