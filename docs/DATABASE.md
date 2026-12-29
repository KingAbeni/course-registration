# Database Documentation

**Engine:** PostgreSQL (hosted on Supabase)  
**Migrations:** `backend/migrations/` — run in filename order via `npm run migrate`

---

## Running Migrations

```bash
cd backend
npm run migrate
```

The runner (`src/config/migrate.js`) reads every `.sql` file in `migrations/` alphabetically and executes them in order. Migrations are idempotent — safe to re-run.

---

## Tables

### `users`
Stores all system accounts regardless of role.

| Column | Type | Notes |
|--------|------|-------|
| `id` | SERIAL PK | |
| `name` | VARCHAR(120) | |
| `email` | VARCHAR(255) | Unique |
| `password` | VARCHAR(255) | bcrypt hash |
| `role` | ENUM | `student`, `faculty`, `advisor`, `admin` |
| `is_active` | BOOLEAN | Default `true` — soft-delete flag |
| `token_version` | INTEGER | Default `0`. Goes up when the password is reset, which ends open sessions |
| `created_at` | TIMESTAMPTZ | |
| `updated_at` | TIMESTAMPTZ | Auto-updated by trigger |

---

### `password_resets`
Stores one-time password reset tokens.

| Column | Type | Notes |
|--------|------|-------|
| `id` | SERIAL PK | |
| `user_id` | INTEGER FK → users | Cascades on delete |
| `token` | VARCHAR(255) | Unique, 32-byte hex |
| `expires_at` | TIMESTAMPTZ | 1 hour from creation |
| `used` | BOOLEAN | Default `false` |
| `created_at` | TIMESTAMPTZ | |

---

### `departments`
Groups courses by academic department.

| Column | Type | Notes |
|--------|------|-------|
| `id` | SERIAL PK | |
| `name` | VARCHAR(120) | Unique |
| `code` | VARCHAR(10) | Unique, e.g. `CS`, `MATH` |
| `created_at` | TIMESTAMPTZ | |

---

### `courses`
The course catalog — what a course is, not when it runs.

| Column | Type | Notes |
|--------|------|-------|
| `id` | SERIAL PK | |
| `code` | VARCHAR(20) | Unique, e.g. `CS101` |
| `name` | VARCHAR(200) | |
| `description` | TEXT | |
| `credits` | SMALLINT | > 0 |
| `department_id` | INTEGER FK → departments | Nullable. A department in use cannot be deleted |
| `created_by` | INTEGER FK → users | Faculty who created it |
| `created_at` | TIMESTAMPTZ | |
| `updated_at` | TIMESTAMPTZ | Auto-updated |

---

### `course_prerequisites`
Many-to-many self-reference — which courses must be completed first.

| Column | Type | Notes |
|--------|------|-------|
| `course_id` | INTEGER FK → courses | PK (composite) |
| `prerequisite_id` | INTEGER FK → courses | PK (composite) |

Constraint: `course_id <> prerequisite_id` (no self-reference). The API also refuses loops, where two courses would need each other.

---

### `course_offerings`
A specific semester section of a course (the "when").

| Column | Type | Notes |
|--------|------|-------|
| `id` | SERIAL PK | |
| `course_id` | INTEGER FK → courses | |
| `faculty_id` | INTEGER FK → users | Assigned faculty |
| `semester` | VARCHAR(20) | `Fall`, `Spring`, `Summer` |
| `academic_year` | SMALLINT | e.g. `2026` |
| `max_enrollment` | SMALLINT | Capacity limit |
| `current_enrollment` | SMALLINT | Auto-managed |
| `status` | ENUM | `active`, `cancelled`, `completed` |
| `created_at` | TIMESTAMPTZ | |
| `updated_at` | TIMESTAMPTZ | Auto-updated |

---

### `schedules`
Day/time/room slots for a course offering.

| Column | Type | Notes |
|--------|------|-------|
| `id` | SERIAL PK | |
| `offering_id` | INTEGER FK → course_offerings | |
| `day_of_week` | VARCHAR(10) | `Monday`–`Saturday` |
| `start_time` | TIME | |
| `end_time` | TIME | Must be > `start_time` |
| `room` | VARCHAR(50) | Nullable |
| `created_at` | TIMESTAMPTZ | |

---

### `registrations`
Student enrollment in a course offering. Drives the approval workflow.

| Column | Type | Notes |
|--------|------|-------|
| `id` | SERIAL PK | |
| `student_id` | INTEGER FK → users | |
| `offering_id` | INTEGER FK → course_offerings | |
| `status` | ENUM | `pending`, `approved`, `rejected`, `dropped` |
| `rejection_reason` | TEXT | Nullable. Cleared when the student registers again |
| `registered_at` | TIMESTAMPTZ | |
| `updated_at` | TIMESTAMPTZ | Auto-updated |

Constraint: `UNIQUE (student_id, offering_id)` — no duplicate registrations. Registering again after a drop or rejection reopens the same row.

---

### `advisor_students`
Assignment of students to academic advisors.

| Column | Type | Notes |
|--------|------|-------|
| `advisor_id` | INTEGER FK → users | |
| `student_id` | INTEGER FK → users | |
| `assigned_at` | TIMESTAMPTZ | |

Primary key is `(advisor_id, student_id)`.

---

### `notifications`
Email and in-app notification log.

| Column | Type | Notes |
|--------|------|-------|
| `id` | SERIAL PK | |
| `user_id` | INTEGER FK → users | Recipient |
| `type` | ENUM | `registration_confirmation`, `approval`, `rejection`, `schedule_update`, `general` |
| `subject` | VARCHAR(255) | |
| `message` | TEXT | |
| `is_read` | BOOLEAN | Default `false` |
| `created_at` | TIMESTAMPTZ | |

---

## Entity Relationship Overview

```
departments ──< courses >── course_prerequisites
                  │
                  └──< course_offerings >── schedules
                               │
                               └──< registrations >── users
                                                         │
                               advisor_students >────────┤
                                                         │
                               notifications >───────────┘
                               password_resets >──────────┘
```
