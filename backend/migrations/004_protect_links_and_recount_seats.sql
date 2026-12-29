-- =============================================================
-- UCRP Migration 004
-- 1. A faculty or department that is still in use can't be deleted.
-- 2. Corrects the number of seats taken in each offering.
-- =============================================================

-- These links were ON DELETE SET NULL, so deleting a faculty or department
-- silently cleared it from every department, course and user that used it.
-- With the default rule the delete fails instead, and the API answers 409.
ALTER TABLE departments
  DROP CONSTRAINT IF EXISTS departments_school_faculty_id_fkey,
  ADD  CONSTRAINT departments_school_faculty_id_fkey
    FOREIGN KEY (school_faculty_id) REFERENCES school_faculties(id);

ALTER TABLE courses
  DROP CONSTRAINT IF EXISTS courses_department_id_fkey,
  ADD  CONSTRAINT courses_department_id_fkey
    FOREIGN KEY (department_id) REFERENCES departments(id);

ALTER TABLE users
  DROP CONSTRAINT IF EXISTS users_department_id_fkey,
  ADD  CONSTRAINT users_department_id_fkey
    FOREIGN KEY (department_id) REFERENCES departments(id);

-- Rejected requests used to keep their seat. Count the real ones again.
UPDATE course_offerings co
SET current_enrollment = taken.seats
FROM (
  SELECT o.id, COUNT(r.id) AS seats
  FROM course_offerings o
  LEFT JOIN registrations r
         ON r.offering_id = o.id AND r.status IN ('pending', 'approved')
  GROUP BY o.id
) taken
WHERE taken.id = co.id
  AND co.current_enrollment <> taken.seats;
