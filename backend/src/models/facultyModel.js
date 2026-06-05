const pool = require('../config/db');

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

const addPrerequisite = async (courseId, prerequisiteId) => {
  await pool.query(
    `INSERT INTO course_prerequisites (course_id, prerequisite_id)
     VALUES ($1, $2) ON CONFLICT DO NOTHING`,
    [courseId, prerequisiteId]
  );
};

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

const getOfferingForFaculty = async (offeringId, facultyId) => {
  const { rows } = await pool.query(
    `SELECT co.*, c.name AS course_name, c.code AS course_code
     FROM course_offerings co
     JOIN courses c ON c.id = co.course_id
     WHERE co.id = $1 AND co.faculty_id = $2`,
    [offeringId, facultyId]
  );
  return rows[0] || null;
};

const updateOffering = async (offeringId, facultyId, { maxEnrollment, status }) => {
  const { rows } = await pool.query(
    `UPDATE course_offerings
     SET max_enrollment = COALESCE($3, max_enrollment),
         status         = COALESCE($4, status)
     WHERE id = $1 AND faculty_id = $2
     RETURNING *`,
    [offeringId, facultyId, maxEnrollment || null, status || null]
  );
  return rows[0] || null;
};

// ── Schedules ─────────────────────────────────────────────────────────────────

const checkRoomConflict = async (dayOfWeek, startTime, endTime, room) => {
  if (!room) return [];
  const { rows } = await pool.query(
    `SELECT s.day_of_week, s.start_time, s.end_time, s.room,
            c.code, c.name
     FROM schedules s
     JOIN course_offerings co ON co.id = s.offering_id
     JOIN courses c ON c.id = co.course_id
     WHERE s.day_of_week = $1
       AND s.start_time  < $3
       AND s.end_time    > $2
       AND s.room        = $4
       AND co.status     = 'active'`,
    [dayOfWeek, startTime, endTime, room]
  );
  return rows;
};

const addSchedule = async ({ offeringId, dayOfWeek, startTime, endTime, room }) => {
  const { rows } = await pool.query(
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

// ── Department catalog (all courses in a department) ─────────────────────────

const getDepartmentCourses = async (departmentId) => {
  if (!departmentId) return [];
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
     WHERE c.department_id = $1
     GROUP BY c.id, d.name
     ORDER BY c.code`,
    [departmentId]
  );
  return rows;
};

// ── Catalog (for prereq picker) ───────────────────────────────────────────────

const getAllCourses = async () => {
  const { rows } = await pool.query(
    'SELECT id, code, name, credits FROM courses ORDER BY code'
  );
  return rows;
};

module.exports = {
  createCourse, getMyCourses, getCourseByIdForFaculty, updateCourse,
  addPrerequisite, removePrerequisite,
  createOffering, getMyOfferings, getOfferingForFaculty, updateOffering,
  checkRoomConflict, addSchedule, deleteSchedule,
  getAllCourses, getDepartmentCourses,
};
