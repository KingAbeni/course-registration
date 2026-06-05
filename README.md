# University Course Registration Portal (UCRP)

A full-stack web application that automates university course registration for four roles: **Students**, **Faculty**, **Advisors**, and **Administrators**.

---

## Tech Stack

| Layer | Technology |
|-------|-----------|
| Backend | Node.js 18, Express.js |
| Frontend | React 18, Vite |
| Database | PostgreSQL (Supabase) |
| Auth | JWT + bcryptjs |
| HTTP Client | Axios |
| Logging | Morgan |

---

## Quick Start

```bash
# 1 — Clone and install
cd backend  && npm install
cd ../frontend && npm install

# 2 — Configure environment
cd backend  && cp .env.example .env   # fill in DB credentials + JWT secret
cd ../frontend && cp .env.example .env  # set VITE_API_URL=http://localhost:5000/api

# 3 — Create all database tables
cd backend && npm run migrate

# 4 — Start both servers (two terminals)
cd backend  && npm run dev   # → http://localhost:5000
cd frontend && npm run dev   # → http://localhost:3000
```

Full setup guide → [docs/SETUP.md](docs/SETUP.md)

---

## Documentation

| Document | Contents |
|----------|---------|
| [docs/API.md](docs/API.md) | All API endpoints — request/response examples, role access matrix |
| [docs/DATABASE.md](docs/DATABASE.md) | All 10 tables — columns, types, constraints, ER overview |
| [docs/SETUP.md](docs/SETUP.md) | Installation, environment variables, folder structure |

---

## Features by Role

### Student
- Browse and search the course catalog (filter by department, semester)
- Register for course offerings (system checks capacity, prerequisites, schedule conflicts)
- View registration status (pending / approved / rejected / dropped)
- Drop courses
- View weekly timetable grid

### Faculty
- Create courses and define prerequisites
- Open courses for registration (create offerings with semester, capacity)
- Manage timetable slots per offering (room-conflict detection)
- Update enrollment capacity and offering status

### Advisor
- View assigned students and their registration history
- Approve or reject pending enrollment requests (with reason)
- Receive advisor-assignment notifications

### Admin
- Create and manage all user accounts (any role)
- Assign students to advisors
- View system-wide registration statistics and activity log
- Monitor enrollment across all courses

---

## Project Structure

```
course-registration/
├── backend/
│   ├── migrations/          # SQL files — run with: npm run migrate
│   │   ├── 001_initial_schema.sql
│   │   └── 002_full_schema.sql
│   ├── src/
│   │   ├── config/          # DB pool, migration runner
│   │   ├── controllers/     # Request handlers (one per module)
│   │   ├── middleware/       # JWT authenticate + role authorize
│   │   ├── models/          # DB query functions
│   │   ├── routes/          # Express routers
│   │   ├── services/        # Email service (console in dev, SMTP in prod)
│   │   ├── app.js           # Express app
│   │   └── server.js        # Entry point
│   ├── test/                # Scenario & smoke test suite
│   ├── .env.example         # Copy to .env and fill in credentials
│   └── package.json
│
└── frontend/
    ├── src/
    │   ├── components/      # Layouts (Student, Faculty, Advisor, Admin) + ProtectedRoute
    │   ├── context/         # AuthContext — login / logout / user state
    │   ├── pages/           # Pages grouped by role
    │   │   ├── student/     # Courses, MyRegistrations, Timetable
    │   │   ├── faculty/     # MyCourses, MyOfferings
    │   │   ├── advisor/     # PendingApprovals, MyStudents
    │   │   └── admin/       # Dashboard, Users, Assignments
    │   ├── services/        # Axios API client (auto-injects JWT)
    │   └── App.jsx          # All routes with nested role-based protection
    ├── .env.example
    └── package.json
```

---

## API Summary

**Base URL:** `http://localhost:5000/api`

| Group | Endpoints |
|-------|-----------|
| Auth | `POST /auth/register` · `POST /auth/login` · `GET /auth/me` · `POST /auth/forgot-password` · `POST /auth/reset-password` |
| Courses | `GET /courses` · `GET /courses/departments` · `GET /courses/:id` |
| Registrations | `POST /registrations` · `GET /registrations/my` · `GET /registrations/timetable` · `PATCH /registrations/:id/drop` |
| Faculty | `GET/POST /faculty/courses` · `PUT /faculty/courses/:id` · `POST/DELETE /faculty/courses/:id/prerequisites/:prereqId` · `GET/POST /faculty/offerings` · `PUT /faculty/offerings/:id` · `POST/DELETE /faculty/offerings/:id/schedules` |
| Advisor | `GET /advisor/students` · `GET /advisor/students/:id/history` · `POST/DELETE /advisor/students` · `GET /advisor/approvals/pending` · `GET /advisor/approvals/all` · `PATCH /advisor/approvals/:id/approve` · `PATCH /advisor/approvals/:id/reject` |
| Admin | `GET/POST /admin/users` · `PUT /admin/users/:id` · `PATCH /admin/users/:id/deactivate` · `PATCH /admin/users/:id/reactivate` · `GET /admin/stats` · `GET /admin/advisors` · `GET /admin/students/unassigned` · `POST /admin/assignments` |

Full documentation → [docs/API.md](docs/API.md)

---

## Sprint Progress

| Sprint | Epic | Stories | Status |
|--------|------|---------|--------|
| 1 | EP1 — Project Setup | UCRP-1, UCRP-2 | ✅ Done |
| 1 | EP2 — Authentication | UCRP-3, UCRP-4, UCRP-5 | ✅ Done |
| 2 | EP3 — Student Module | UCRP-6, UCRP-7, UCRP-8, UCRP-9 | ✅ Done |
| 3 | EP4 — Faculty Module | UCRP-10, UCRP-11, UCRP-12 | ✅ Done |
| 3 | EP7 — Course Management | UCRP-17, UCRP-18 | ✅ Done |
| 4 | EP5 — Advisor Module | UCRP-13, UCRP-14 | ✅ Done |
| 4 | EP6 — Admin Module | UCRP-15, UCRP-16 | ✅ Done |
| 5 | EP10 — Testing & QA | UCRP-22 | ✅ Done (58/58 scenarios) |
| — | EP8 — Notifications (email) | UCRP-19, UCRP-20 | 🔲 Pending (SMTP wiring) |
| — | EP9 — Reporting | UCRP-21 | 🔲 Pending |
| — | EP11 — Deployment | UCRP-23, UCRP-24 | 🔲 Pending |

---

## Running Tests

```bash
cd backend

# Auth transaction log (all 16 auth scenarios)
node test/auth.test.js

# Sprint 4 advisor + admin endpoints
node test/sprint4.test.js

# Full realistic scenario suite (58 edge cases)
node test/scenarios.test.js
```
