# University Course Registration Portal

A full-stack web platform that automates university course registration for Students, Faculty, Advisors, and Administrators.

## Tech Stack

| Layer | Technology |
|-------|-----------|
| Backend | Node.js 18, Express.js |
| Frontend | React 18, Vite |
| Database | PostgreSQL (Supabase) |
| Auth | JWT + bcryptjs |
| HTTP Client | Axios |

---

## Quick Start

```bash
# 1. Install dependencies
cd backend  && npm install
cd ../frontend && npm install

# 2. Configure environment
cd backend  && cp .env.example .env   # fill in DB credentials + JWT secret
cd ../frontend && cp .env.example .env  # set VITE_API_URL

# 3. Create tables
cd backend && npm run migrate

# 4. Start servers (two terminals)
cd backend  && npm run dev   # http://localhost:5000
cd frontend && npm run dev   # http://localhost:3000
```

Full setup instructions → [docs/SETUP.md](docs/SETUP.md)

---

## Documentation

| Document | Contents |
|----------|---------|
| [docs/SETUP.md](docs/SETUP.md) | Installation, configuration, scripts |
| [docs/API.md](docs/API.md) | All API endpoints with request/response examples |
| [docs/DATABASE.md](docs/DATABASE.md) | Schema reference — all tables and columns |

---

## Sprint Progress

| Sprint | Epic | Stories | Status |
|--------|------|---------|--------|
| 1 | EP1 — Project Setup | UCRP-1, UCRP-2 | ✅ Done |
| 1 | EP2 — Authentication | UCRP-3, UCRP-4, UCRP-5 | ✅ Done |
| 2 | EP3 — Student Module | UCRP-6 to UCRP-9 | 🔲 Next |
| 3 | EP4 — Faculty Module | UCRP-10 to UCRP-12 | 🔲 Pending |
| 3 | EP7 — Course Management | UCRP-17, UCRP-18 | 🔲 Pending |
| 4 | EP5 — Advisor Module | UCRP-13, UCRP-14 | 🔲 Pending |
| 4 | EP6 — Admin Module | UCRP-15, UCRP-16 | 🔲 Pending |
| 4 | EP8 — Notifications | UCRP-19, UCRP-20 | 🔲 Pending |
| 5 | EP9 — Reporting | UCRP-21 | 🔲 Pending |
| 5 | EP10 — Testing & QA | UCRP-22 | 🔲 Pending |
| 5 | EP11 — Deployment | UCRP-23, UCRP-24 | 🔲 Pending |

---

## User Roles

| Role | Access |
|------|--------|
| `student` | Browse courses, register, drop, view timetable |
| `faculty` | Create offerings, set capacity and prerequisites |
| `advisor` | Approve/reject student registrations, monitor students |
| `admin` | Manage all users, monitor registrations, generate reports |
