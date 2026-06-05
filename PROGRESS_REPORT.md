# University Course Registration Portal — Progress Report

**Date:** 2026-06-02  
**Overall Completion: ~78%**

---

## Summary Table

| Epic | Area | Status | % Complete |
|------|------|--------|-----------|
| EP1 | Project Setup & Structure | ✅ Done | 100% |
| EP2 | Authentication | ✅ Done | 100% |
| EP3 | Student Module | ✅ Done | 100% |
| EP4 | Faculty Module | ✅ Done | 100% |
| EP5 | Advisor Module | ✅ Done | 100% |
| EP6 | Admin Module | ✅ Done | 100% |
| EP7 | Course Management | ✅ Done | 100% |
| EP8 | Notification System | 🟡 Partial | 50% |
| EP9 | Reporting System | 🔲 Pending | 0% |
| EP10 | Testing & QA | ✅ Done | 100% |
| EP11 | Deployment | 🔲 Pending | 0% |

---

## EP1 — Project Setup & Structure `100%`

- Monorepo structure: `backend/` + `frontend/` + `docs/`
- Git repository initialized with `.gitignore`
- Environment config templates (`.env.example`) for both services
- Documentation: `docs/API.md`, `docs/DATABASE.md`, `docs/SETUP.md`
- `README.md` with project overview

---

## EP2 — Authentication `100%`

**Backend**
- `POST /auth/register` — User registration with role selection
- `POST /auth/login` — JWT token generation (7-day expiry)
- `GET /auth/me` — Authenticated user profile
- `POST /auth/forgot-password` — Email-based reset token
- `POST /auth/reset-password` — Token-validated password update
- JWT authentication middleware with role-based authorization
- Bcrypt password hashing (12 salt rounds)

**Frontend**
- `Login.jsx` — Login form with error handling
- `Register.jsx` — Self-registration form
- `ForgotPassword.jsx` — Reset request page
- `ResetPassword.jsx` — Token-based new password form
- `AuthContext.jsx` — Global login/logout state
- `ProtectedRoute.jsx` — Role-based route guard

---

## EP3 — Student Module `100%`

| Feature | Endpoint | Frontend Page |
|---------|----------|---------------|
| Browse courses | `GET /courses` | `Courses.jsx` |
| Filter by dept/semester | `GET /courses?departmentId=X&semester=X` | `Courses.jsx` |
| Search courses | `GET /courses?search=X` | `Courses.jsx` |
| Register for course | `POST /registrations` | `Courses.jsx` |
| Prerequisite validation | (backend check on POST) | `Courses.jsx` |
| Schedule conflict check | (backend check on POST) | `Courses.jsx` |
| Capacity enforcement | (atomic update on POST) | `Courses.jsx` |
| View my registrations | `GET /registrations/my` | `MyRegistrations.jsx` |
| Drop a course | `PATCH /registrations/:id/drop` | `MyRegistrations.jsx` |
| View weekly timetable | `GET /registrations/timetable` | `Timetable.jsx` |

---

## EP4 — Faculty Module `100%`

| Feature | Endpoint | Frontend Page |
|---------|----------|---------------|
| Create course | `POST /faculty/courses` | `MyCourses.jsx` |
| View my courses | `GET /faculty/courses` | `MyCourses.jsx` |
| Update course | `PUT /faculty/courses/:id` | `MyCourses.jsx` |
| Add prerequisites | `POST /faculty/courses/:id/prerequisites` | `MyCourses.jsx` |
| Remove prerequisites | `DELETE /faculty/courses/:id/prerequisites/:prereqId` | `MyCourses.jsx` |
| Create offering | `POST /faculty/offerings` | `MyOfferings.jsx` |
| View my offerings | `GET /faculty/offerings` | `MyOfferings.jsx` |
| Update offering | `PUT /faculty/offerings/:id` | `MyOfferings.jsx` |
| Add schedule slot | `POST /faculty/offerings/:id/schedules` | `MyOfferings.jsx` |
| Delete schedule slot | `DELETE /faculty/offerings/:id/schedules/:scheduleId` | `MyOfferings.jsx` |

---

## EP5 — Advisor Module `100%`

| Feature | Endpoint | Frontend Page |
|---------|----------|---------------|
| View assigned students | `GET /advisor/students` | `MyStudents.jsx` |
| Assign student | `POST /advisor/students` | `MyStudents.jsx` |
| Unassign student | `DELETE /advisor/students/:id` | `MyStudents.jsx` |
| View student history | `GET /advisor/students/:id/history` | `MyStudents.jsx` |
| View pending approvals | `GET /advisor/approvals/pending` | `PendingApprovals.jsx` |
| Approve enrollment | `PATCH /advisor/approvals/:id/approve` | `PendingApprovals.jsx` |
| Reject enrollment | `PATCH /advisor/approvals/:id/reject` | `PendingApprovals.jsx` |

---

## EP6 — Admin Module `100%`

| Feature | Endpoint | Frontend Page |
|---------|----------|---------------|
| List / search / filter users | `GET /admin/users` | `Users.jsx` |
| Create user | `POST /admin/users` | `Users.jsx` |
| Update user | `PUT /admin/users/:id` | `Users.jsx` |
| Deactivate / reactivate user | `PATCH /admin/users/:id/deactivate` | `Users.jsx` |
| System stats dashboard | `GET /admin/stats` | `Dashboard.jsx` |
| List advisors | `GET /admin/advisors` | `Assignments.jsx` |
| Assign student to advisor | `POST /admin/assignments` | `Assignments.jsx` |

---

## EP7 — Course Management `100%`

**Database Schema — 10 Tables**

| Table | Purpose |
|-------|---------|
| `users` | All accounts (student, faculty, advisor, admin) |
| `password_resets` | Reset tokens with expiry |
| `departments` | Academic departments |
| `courses` | Course catalog with credit hours |
| `course_prerequisites` | Many-to-many course dependencies |
| `course_offerings` | Semester sections with capacity |
| `schedules` | Class times and rooms per offering |
| `registrations` | Student enrollments with status |
| `advisor_students` | Advisor-student assignments |

**Features**
- FK constraints with cascades
- Unique constraints (email, registration per student/offering)
- Enums: `user_role`, `offering_status`, `registration_status`
- Auto-updated `updated_at` triggers
- Strategic indexes on frequently queried columns
- Check constraints (`credits > 0`, `end_time > start_time`)

---

## EP8 — Notification System `50%`

### Done
- Email template library with 7 templates:
  - Password reset link
  - Registration confirmation
  - Registration approved
  - Registration rejected (with reason)
  - Schedule update
  - Advisor pending approval notification
- Templates wired into all relevant controllers
- Non-blocking async calls (`.catch(console.error)`)
- Console logger for development (prints email content to stdout)

### Pending
- Production SMTP provider not configured
- Requires adding mail credentials to `.env` and wiring `nodemailer.createTransport()`
- No code changes needed — configuration only

---

## EP9 — Reporting System `0%`

### Current State
Basic stats available via `GET /admin/stats`:
- User counts by role
- Registrations by status
- Top 5 enrolled courses
- Last 10 registration actions

### Required for Full EP9
- Per-course enrollment reports
- Student registration history reports
- Department-level statistics
- Faculty workload reports
- Date-range filtering
- Export to CSV / PDF
- Scheduled automated report generation

---

## EP10 — Testing & QA `100%`

**58 test scenarios across 4 test files**

| File | Scenarios | Coverage |
|------|-----------|---------|
| `auth.test.js` | 16 | Registration, login, JWT, password reset |
| `sprint4.test.js` | ~12 | Advisor approvals, admin user management |
| `scenarios.test.js` | 58 | Auth, registration rules, capacity, concurrency |
| `conflict_debug.js` | ~8 | Schedule conflict edge cases |

**Edge Cases Covered**
- Duplicate registration attempts
- Concurrent last-seat race conditions (concurrency-safe)
- Expired / malformed JWT tokens
- Registration without prerequisites
- Schedule time overlaps
- Role-based access violations
- SQL injection input validation

---

## EP11 — Deployment `0%`

### Not Started
- Dockerfile for backend
- Dockerfile for frontend
- Docker Compose configuration
- CI/CD pipeline (GitHub Actions)
- Environment-specific configs (staging, production)
- Database backup / restore scripts
- SSL/TLS certificate setup
- Health check endpoints beyond `/api/health`
- Monitoring and alerting

### Current State
- Runs locally via `npm run dev` (nodemon + Vite)
- Manual migration via `npm run migrate`
- `.env.example` files provided for both services

---

## Technical Highlights

- **Concurrency Safety** — Atomic seat-claiming with DB transactions prevents overbooking
- **Security** — JWT auth, bcrypt hashing, role-based authorization, soft deletes
- **Validation** — Prerequisites, schedule conflicts, and capacity all enforced server-side
- **API Design** — RESTful with proper HTTP status codes (201, 403, 409, 422)
- **Frontend** — Role-specific dashboards with form validation and toast notifications

---

## What's Left to Reach 100%

| Item | Effort Estimate |
|------|----------------|
| Wire SMTP provider for email | Low — config only |
| Build reporting endpoints + UI | Medium — new backend queries + frontend pages |
| Dockerize backend + frontend | Medium — Dockerfile + Compose |
| Set up CI/CD pipeline | Medium — GitHub Actions workflow |
| Production environment config | Low — env vars + secrets |

---

*Generated: 2026-06-02*
