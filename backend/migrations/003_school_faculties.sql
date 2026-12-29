-- =============================================================
-- UCRP Migration 003
-- Adds school-level faculties (academic units, not user roles),
-- links departments to them, and stores a user's department.
-- =============================================================

-- School faculties (e.g. Faculty of Engineering, Faculty of Science)
CREATE TABLE IF NOT EXISTS school_faculties (
  id   SERIAL       PRIMARY KEY,
  name VARCHAR(150) NOT NULL UNIQUE,
  code VARCHAR(20)  NOT NULL UNIQUE
);

-- Link each department to its parent school faculty
ALTER TABLE departments
  ADD COLUMN IF NOT EXISTS school_faculty_id INTEGER
    REFERENCES school_faculties(id) ON DELETE SET NULL;

-- Every user optionally belongs to one department
ALTER TABLE users
  ADD COLUMN IF NOT EXISTS department_id INTEGER
    REFERENCES departments(id) ON DELETE SET NULL;

-- Seed school faculties, but only into an empty table. This file runs again on
-- every migrate and must not bring back a faculty someone renamed or deleted.
INSERT INTO school_faculties (name, code)
SELECT seed.name, seed.code
FROM (VALUES
  ('Faculty of Engineering',        'ENG'),
  ('Faculty of Science',            'SCI'),
  ('Faculty of Arts & Humanities',  'ARTS'),
  ('Faculty of Business',           'BUS'),
  ('Faculty of Medicine & Health',  'MED'),
  ('Faculty of Law',                'LAW')
) AS seed(name, code)
WHERE NOT EXISTS (SELECT 1 FROM school_faculties);
