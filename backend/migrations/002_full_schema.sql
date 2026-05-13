-- =============================================================
-- UCRP Full Schema — Migration 002
-- Covers: Epics 3-9 (courses, offerings, schedules, registrations,
--         advisor assignments, notifications)
-- =============================================================

-- Reusable trigger function for updated_at
CREATE OR REPLACE FUNCTION update_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- Apply updated_at trigger to users (created in 001)
DO $$ BEGIN
  CREATE TRIGGER trg_users_updated_at
    BEFORE UPDATE ON users
    FOR EACH ROW EXECUTE FUNCTION update_updated_at();
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

-- -------------------------------------------------------------
-- DEPARTMENTS (grouping for courses)
-- -------------------------------------------------------------
CREATE TABLE IF NOT EXISTS departments (
  id         SERIAL       PRIMARY KEY,
  name       VARCHAR(120) NOT NULL UNIQUE,
  code       VARCHAR(10)  NOT NULL UNIQUE,
  created_at TIMESTAMPTZ  NOT NULL DEFAULT NOW()
);

-- -------------------------------------------------------------
-- COURSES (catalog — the "what", not the "when")
-- UCRP-6, UCRP-10, UCRP-12
-- -------------------------------------------------------------
CREATE TABLE IF NOT EXISTS courses (
  id            SERIAL       PRIMARY KEY,
  code          VARCHAR(20)  NOT NULL UNIQUE,
  name          VARCHAR(200) NOT NULL,
  description   TEXT,
  credits       SMALLINT     NOT NULL DEFAULT 3 CHECK (credits > 0),
  department_id INTEGER      REFERENCES departments(id) ON DELETE SET NULL,
  created_by    INTEGER      REFERENCES users(id) ON DELETE SET NULL,
  created_at    TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
  updated_at    TIMESTAMPTZ  NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_courses_code       ON courses(code);
CREATE INDEX IF NOT EXISTS idx_courses_department ON courses(department_id);

DO $$ BEGIN
  CREATE TRIGGER trg_courses_updated_at
    BEFORE UPDATE ON courses
    FOR EACH ROW EXECUTE FUNCTION update_updated_at();
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

-- -------------------------------------------------------------
-- COURSE PREREQUISITES (self-referencing many-to-many)
-- UCRP-12
-- -------------------------------------------------------------
CREATE TABLE IF NOT EXISTS course_prerequisites (
  course_id       INTEGER NOT NULL REFERENCES courses(id) ON DELETE CASCADE,
  prerequisite_id INTEGER NOT NULL REFERENCES courses(id) ON DELETE CASCADE,
  PRIMARY KEY (course_id, prerequisite_id),
  CHECK (course_id <> prerequisite_id)
);

-- -------------------------------------------------------------
-- COURSE OFFERINGS (the "when" — a section of a course)
-- UCRP-10, UCRP-11
-- -------------------------------------------------------------
DO $$ BEGIN
  CREATE TYPE offering_status AS ENUM ('active', 'cancelled', 'completed');
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

CREATE TABLE IF NOT EXISTS course_offerings (
  id                 SERIAL          PRIMARY KEY,
  course_id          INTEGER         NOT NULL REFERENCES courses(id) ON DELETE CASCADE,
  faculty_id         INTEGER         REFERENCES users(id) ON DELETE SET NULL,
  semester           VARCHAR(20)     NOT NULL CHECK (semester IN ('Fall', 'Spring', 'Summer')),
  academic_year      SMALLINT        NOT NULL,
  max_enrollment     SMALLINT        NOT NULL DEFAULT 30 CHECK (max_enrollment > 0),
  current_enrollment SMALLINT        NOT NULL DEFAULT 0  CHECK (current_enrollment >= 0),
  status             offering_status NOT NULL DEFAULT 'active',
  created_at         TIMESTAMPTZ     NOT NULL DEFAULT NOW(),
  updated_at         TIMESTAMPTZ     NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_offerings_course   ON course_offerings(course_id);
CREATE INDEX IF NOT EXISTS idx_offerings_faculty  ON course_offerings(faculty_id);
CREATE INDEX IF NOT EXISTS idx_offerings_semester ON course_offerings(semester, academic_year);

DO $$ BEGIN
  CREATE TRIGGER trg_offerings_updated_at
    BEFORE UPDATE ON course_offerings
    FOR EACH ROW EXECUTE FUNCTION update_updated_at();
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

-- -------------------------------------------------------------
-- SCHEDULES (timetable slots for an offering)
-- UCRP-9, UCRP-15, UCRP-16, UCRP-17, UCRP-18
-- -------------------------------------------------------------
CREATE TABLE IF NOT EXISTS schedules (
  id          SERIAL      PRIMARY KEY,
  offering_id INTEGER     NOT NULL REFERENCES course_offerings(id) ON DELETE CASCADE,
  day_of_week VARCHAR(10) NOT NULL CHECK (day_of_week IN
                ('Monday','Tuesday','Wednesday','Thursday','Friday','Saturday')),
  start_time  TIME        NOT NULL,
  end_time    TIME        NOT NULL,
  room        VARCHAR(50),
  created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CHECK (end_time > start_time)
);

CREATE INDEX IF NOT EXISTS idx_schedules_offering ON schedules(offering_id);

-- -------------------------------------------------------------
-- REGISTRATIONS (student enrolls in an offering)
-- UCRP-7, UCRP-8, UCRP-13
-- -------------------------------------------------------------
DO $$ BEGIN
  CREATE TYPE registration_status AS ENUM ('pending', 'approved', 'rejected', 'dropped');
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

CREATE TABLE IF NOT EXISTS registrations (
  id            SERIAL              PRIMARY KEY,
  student_id    INTEGER             NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  offering_id   INTEGER             NOT NULL REFERENCES course_offerings(id) ON DELETE CASCADE,
  status        registration_status NOT NULL DEFAULT 'pending',
  registered_at TIMESTAMPTZ         NOT NULL DEFAULT NOW(),
  updated_at    TIMESTAMPTZ         NOT NULL DEFAULT NOW(),
  UNIQUE (student_id, offering_id)
);

CREATE INDEX IF NOT EXISTS idx_registrations_student  ON registrations(student_id);
CREATE INDEX IF NOT EXISTS idx_registrations_offering ON registrations(offering_id);
CREATE INDEX IF NOT EXISTS idx_registrations_status   ON registrations(status);

DO $$ BEGIN
  CREATE TRIGGER trg_registrations_updated_at
    BEFORE UPDATE ON registrations
    FOR EACH ROW EXECUTE FUNCTION update_updated_at();
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

-- -------------------------------------------------------------
-- ADVISOR-STUDENT ASSIGNMENTS
-- UCRP-13, UCRP-14
-- -------------------------------------------------------------
CREATE TABLE IF NOT EXISTS advisor_students (
  advisor_id  INTEGER     NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  student_id  INTEGER     NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  assigned_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (advisor_id, student_id)
);

CREATE INDEX IF NOT EXISTS idx_advisor_students_advisor ON advisor_students(advisor_id);
CREATE INDEX IF NOT EXISTS idx_advisor_students_student ON advisor_students(student_id);

-- -------------------------------------------------------------
-- NOTIFICATIONS / EMAIL LOG
-- UCRP-19, UCRP-20
-- -------------------------------------------------------------
DO $$ BEGIN
  CREATE TYPE notification_type AS ENUM (
    'registration_confirmation',
    'approval',
    'rejection',
    'schedule_update',
    'general'
  );
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

CREATE TABLE IF NOT EXISTS notifications (
  id         SERIAL            PRIMARY KEY,
  user_id    INTEGER           NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  type       notification_type NOT NULL DEFAULT 'general',
  subject    VARCHAR(255)      NOT NULL,
  message    TEXT              NOT NULL,
  is_read    BOOLEAN           NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ       NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_notifications_user   ON notifications(user_id);
CREATE INDEX IF NOT EXISTS idx_notifications_unread ON notifications(user_id, is_read)
  WHERE is_read = FALSE;
