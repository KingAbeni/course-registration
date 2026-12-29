const pool = require('../config/db');

const getAll = async ({ search, departmentId, semester } = {}) => {
  const { rows } = await pool.query(
    `SELECT
       c.id, c.code, c.name, c.description, c.credits,
       d.name AS department,
       (SELECT COALESCE(json_agg(json_build_object(
          'id', pr.id, 'code', pr.code, 'name', pr.name
        ) ORDER BY pr.code), '[]'::json)
        FROM course_prerequisites cp
        JOIN courses pr ON pr.id = cp.prerequisite_id
        WHERE cp.course_id = c.id
       ) AS prerequisites,
       COALESCE(
         json_agg(
           json_build_object(
             'id',                 co.id,
             'semester',           co.semester,
             'academic_year',      co.academic_year,
             'faculty',            u.name,
             'max_enrollment',     co.max_enrollment,
             'current_enrollment', co.current_enrollment,
             'spots_left',         co.max_enrollment - co.current_enrollment,
             'schedules', (
               SELECT COALESCE(json_agg(json_build_object(
                 'day',        s.day_of_week,
                 'start_time', s.start_time,
                 'end_time',   s.end_time,
                 'room',       s.room
               )), '[]'::json)
               FROM schedules s WHERE s.offering_id = co.id
             )
           )
         ) FILTER (WHERE co.id IS NOT NULL),
         '[]'::json
       ) AS offerings
     FROM courses c
     LEFT JOIN departments d ON d.id = c.department_id
     LEFT JOIN course_offerings co
            ON co.course_id = c.id AND co.status = 'active'
           AND ($3::text IS NULL OR co.semester = $3)
     LEFT JOIN users u ON u.id = co.faculty_id
     WHERE ($1::text IS NULL OR c.name ILIKE '%' || $1 || '%'
                              OR c.code ILIKE '%' || $1 || '%')
       AND ($2::int  IS NULL OR c.department_id = $2)
     GROUP BY c.id, d.name
     -- with a semester chosen, leave out courses that don't run in it
     HAVING $3::text IS NULL OR COUNT(co.id) > 0
     ORDER BY c.code`,
    [search || null, departmentId || null, semester || null]
  );
  return rows;
};

const getById = async (id) => {
  const { rows } = await pool.query(
    `SELECT
       c.id, c.code, c.name, c.description, c.credits,
       d.name AS department,
       COALESCE(
         json_agg(DISTINCT jsonb_build_object(
           'id',             pr.id,
           'code',           pr.code,
           'name',           pr.name
         )) FILTER (WHERE pr.id IS NOT NULL),
         '[]'::json
       ) AS prerequisites,
       COALESCE(
         json_agg(DISTINCT jsonb_build_object(
           'id',                 co.id,
           'semester',           co.semester,
           'academic_year',      co.academic_year,
           'faculty',            u.name,
           'max_enrollment',     co.max_enrollment,
           'current_enrollment', co.current_enrollment,
           'spots_left',         co.max_enrollment - co.current_enrollment,
           'status',             co.status
         )) FILTER (WHERE co.id IS NOT NULL),
         '[]'::json
       ) AS offerings
     FROM courses c
     LEFT JOIN departments d ON d.id = c.department_id
     LEFT JOIN course_prerequisites cp ON cp.course_id = c.id
     LEFT JOIN courses pr ON pr.id = cp.prerequisite_id
     LEFT JOIN course_offerings co ON co.course_id = c.id
     LEFT JOIN users u ON u.id = co.faculty_id
     WHERE c.id = $1
     GROUP BY c.id, d.name`,
    [id]
  );
  return rows[0] || null;
};

const getOfferingById = async (offeringId) => {
  const { rows } = await pool.query(
    `SELECT co.*, c.id AS course_id, c.name AS course_name, c.code AS course_code,
            u.name AS faculty_name
     FROM course_offerings co
     JOIN courses c ON c.id = co.course_id
     LEFT JOIN users u ON u.id = co.faculty_id
     WHERE co.id = $1`,
    [offeringId]
  );
  return rows[0] || null;
};

const getOfferingSchedules = async (offeringId, client = pool) => {
  const { rows } = await client.query(
    'SELECT * FROM schedules WHERE offering_id = $1',
    [offeringId]
  );
  return rows;
};

const getDepartments = async (schoolFacultyId) => {
  const { rows } = await pool.query(
    `SELECT id, name, code, school_faculty_id
     FROM departments
     WHERE ($1::int IS NULL OR school_faculty_id = $1)
     ORDER BY name`,
    [schoolFacultyId || null]
  );
  return rows;
};

const getSchoolFaculties = async () => {
  const { rows } = await pool.query(
    'SELECT id, name, code FROM school_faculties ORDER BY name'
  );
  return rows;
};

module.exports = {
  getAll, getById, getOfferingById, getOfferingSchedules,
  getDepartments, getSchoolFaculties,
};
