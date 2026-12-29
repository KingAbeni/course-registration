const pool = require('../config/db');

// ── Users ─────────────────────────────────────────────────────────────────────

const USER_FILTER = `
     WHERE ($1::text IS NULL OR u.role::text = $1)
       AND ($2::text IS NULL
            OR u.name  ILIKE '%' || $2 || '%'
            OR u.email ILIKE '%' || $2 || '%')
       AND ($3::boolean IS NULL OR u.is_active = $3)`;

// Without a limit this returns everyone. The total ignores the page.
const getUsers = async ({ role, search, isActive, page = 1, limit = null } = {}) => {
  const filter = [role || null, search || null, isActive ?? null];
  const { rows: users } = await pool.query(
    `SELECT
       u.id, u.name, u.email, u.role, u.is_active, u.created_at,
       u.department_id,
       d.name  AS department_name,
       sf.name AS faculty_name,
       COUNT(r.id) AS registration_count
     FROM users u
     LEFT JOIN departments d ON d.id = u.department_id
     LEFT JOIN school_faculties sf ON sf.id = d.school_faculty_id
     LEFT JOIN registrations r ON r.student_id = u.id
     ${USER_FILTER}
     GROUP BY u.id, d.name, sf.name
     ORDER BY u.created_at DESC, u.id DESC
     LIMIT $4 OFFSET $5`,
    [...filter, limit, (page - 1) * (limit || 0)]
  );
  const { rows } = await pool.query(
    `SELECT COUNT(*)::int AS total FROM users u ${USER_FILTER}`, filter
  );
  return { users, total: rows[0].total };
};

const getUserById = async (id) => {
  const { rows } = await pool.query(
    `SELECT id, name, email, role, department_id, is_active, created_at
     FROM users WHERE id = $1`,
    [id]
  );
  return rows[0] || null;
};

const updateUser = async (id, { name, role, is_active }) => {
  const { rows } = await pool.query(
    `UPDATE users
     SET name      = COALESCE($2, name),
         role      = COALESCE($3, role),
         is_active = COALESCE($4, is_active)
     WHERE id = $1
     RETURNING id, name, email, role, department_id, is_active`,
    [id, name || null, role || null, is_active ?? null]
  );
  return rows[0] || null;
};

const setUserDepartment = async (userId, departmentId) => {
  const { rows } = await pool.query(
    `UPDATE users SET department_id = $2 WHERE id = $1
     RETURNING id, name, email, role, department_id, is_active`,
    [userId, departmentId || null]
  );
  return rows[0] || null;
};

// ── Statistics (UCRP-16) ──────────────────────────────────────────────────────

const getStats = async () => {
  const [users, registrations, activeOfferings, topCourses, recentActivity] = await Promise.all([
    // users by role
    pool.query(
      `SELECT role, COUNT(*) AS count,
              COUNT(*) FILTER (WHERE is_active = TRUE) AS active
       FROM users GROUP BY role ORDER BY role`
    ),
    // registrations by status
    pool.query(
      `SELECT status, COUNT(*) AS count FROM registrations GROUP BY status ORDER BY status`
    ),
    pool.query(
      `SELECT COUNT(*)::int AS count FROM course_offerings WHERE status = 'active'`
    ),
    // top 5 most enrolled courses
    pool.query(
      `SELECT c.code, c.name, co.semester, co.academic_year,
              co.current_enrollment, co.max_enrollment
       FROM course_offerings co
       JOIN courses c ON c.id = co.course_id
       WHERE co.status = 'active'
       ORDER BY co.current_enrollment DESC
       LIMIT 5`
    ),
    // last 10 registration actions
    pool.query(
      `SELECT r.id, r.status, r.registered_at, r.updated_at,
              u.name AS student, c.code, c.name AS course
       FROM registrations r
       JOIN users u ON u.id = r.student_id
       JOIN course_offerings co ON co.id = r.offering_id
       JOIN courses c ON c.id = co.course_id
       ORDER BY r.updated_at DESC
       LIMIT 10`
    ),
  ]);

  return {
    users:          users.rows,
    registrations:  registrations.rows,
    active_offerings: activeOfferings.rows[0].count,
    top_courses:    topCourses.rows,
    recent_activity: recentActivity.rows,
  };
};

// ── Advisor-student assignments (admin manages) ───────────────────────────────

const getAdvisors = async () => {
  const { rows } = await pool.query(
    `SELECT u.id, u.name, u.email,
            COUNT(ads.student_id) AS student_count
     FROM users u
     LEFT JOIN advisor_students ads ON ads.advisor_id = u.id
     WHERE u.role = 'advisor' AND u.is_active = TRUE
     GROUP BY u.id
     ORDER BY u.name`
  );
  return rows;
};

// Students nobody can approve for: no advisor, or only one who has since been
// deactivated or moved to another role
const getUnassignedStudents = async () => {
  const { rows } = await pool.query(
    `SELECT u.id, u.name, u.email
     FROM users u
     WHERE u.role = 'student' AND u.is_active = TRUE
       AND NOT EXISTS (
         SELECT 1 FROM advisor_students ads
         JOIN users a ON a.id = ads.advisor_id
         WHERE ads.student_id = u.id
           AND a.role = 'advisor' AND a.is_active = TRUE
       )
     ORDER BY u.name`
  );
  return rows;
};

// Also drops the student's link to a former advisor, so they don't end up with
// two if that account is reactivated later
const assignStudentToAdvisor = async (advisorId, studentId) => {
  await pool.query(
    `WITH former AS (
       DELETE FROM advisor_students ads
       USING users a
       WHERE ads.student_id = $2
         AND ads.advisor_id <> $1
         AND a.id = ads.advisor_id
         AND (a.role <> 'advisor' OR NOT a.is_active)
     )
     INSERT INTO advisor_students (advisor_id, student_id)
     VALUES ($1, $2) ON CONFLICT DO NOTHING`,
    [advisorId, studentId]
  );
};

// ── School Faculties CRUD ─────────────────────────────────────────────────────

const getSchoolFaculties = async () => {
  const { rows } = await pool.query(
    `SELECT sf.id, sf.name, sf.code,
            COUNT(d.id) AS department_count
     FROM school_faculties sf
     LEFT JOIN departments d ON d.school_faculty_id = sf.id
     GROUP BY sf.id
     ORDER BY sf.name`
  );
  return rows;
};

const createSchoolFaculty = async ({ name, code }) => {
  const { rows } = await pool.query(
    `INSERT INTO school_faculties (name, code) VALUES ($1, $2) RETURNING *`,
    [name, code.toUpperCase()]
  );
  return rows[0];
};

const updateSchoolFaculty = async (id, { name, code }) => {
  const { rows } = await pool.query(
    `UPDATE school_faculties
     SET name = COALESCE($2, name),
         code = COALESCE($3, code)
     WHERE id = $1 RETURNING *`,
    [id, name || null, code ? code.toUpperCase() : null]
  );
  return rows[0] || null;
};

const deleteSchoolFaculty = async (id) => {
  const { rowCount } = await pool.query(
    'DELETE FROM school_faculties WHERE id = $1', [id]
  );
  return rowCount > 0;
};

// ── Departments CRUD ─────────────────────────────────────────────────────────

const getAdminDepartments = async () => {
  const { rows } = await pool.query(
    `SELECT d.id, d.name, d.code, d.school_faculty_id,
            sf.name AS faculty_name
     FROM departments d
     LEFT JOIN school_faculties sf ON sf.id = d.school_faculty_id
     ORDER BY sf.name NULLS LAST, d.name`
  );
  return rows;
};

const createDepartment = async ({ name, code, school_faculty_id }) => {
  const { rows } = await pool.query(
    `INSERT INTO departments (name, code, school_faculty_id) VALUES ($1, $2, $3) RETURNING *`,
    [name, code.toUpperCase(), school_faculty_id]
  );
  return rows[0];
};

const updateDepartment = async (id, { name, code, school_faculty_id }) => {
  const { rows } = await pool.query(
    `UPDATE departments
     SET name              = COALESCE($2, name),
         code              = COALESCE($3, code),
         school_faculty_id = COALESCE($4, school_faculty_id)
     WHERE id = $1 RETURNING *`,
    [id, name || null, code ? code.toUpperCase() : null, school_faculty_id || null]
  );
  return rows[0] || null;
};

const deleteDepartment = async (id) => {
  const { rowCount } = await pool.query(
    'DELETE FROM departments WHERE id = $1', [id]
  );
  return rowCount > 0;
};

module.exports = {
  getUsers, getUserById, updateUser, setUserDepartment,
  getStats, getAdvisors, getUnassignedStudents, assignStudentToAdvisor,
  getSchoolFaculties, createSchoolFaculty, updateSchoolFaculty, deleteSchoolFaculty,
  getAdminDepartments, createDepartment, updateDepartment, deleteDepartment,
};
