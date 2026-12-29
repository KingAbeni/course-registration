# Setup Guide

## Prerequisites

| Tool | Minimum Version |
|------|----------------|
| Node.js | 20.x |
| npm | 9.x |
| PostgreSQL | 14.x (or Supabase account) |

---

## 1. Clone and install

```bash
git clone <repo-url>
cd course-registration

# Install backend dependencies
cd backend && npm install

# Install frontend dependencies
cd ../frontend && npm install
```

---

## 2. Configure environment variables

### Backend

```bash
cd backend
cp .env.example .env
```

Open `backend/.env` and fill in:

| Variable | Description | Example |
|----------|-------------|---------|
| `PORT` | Backend port | `5000` |
| `NODE_ENV` | Environment. Emails are only sent with `production` | `development` |
| `FRONTEND_URL` | Frontend origin for CORS and for links in emails | `http://localhost:3000` |
| `TRUST_PROXY` | Number of reverse proxies in front of the backend | `0` |
| `DB_HOST` | PostgreSQL host | `aws-1-ap-southeast-1.pooler.supabase.com` |
| `DB_PORT` | PostgreSQL port | `5432` |
| `DB_NAME` | Database name | `postgres` |
| `DB_USER` | Database user | `postgres.yourprojectref` |
| `DB_PASSWORD` | Database password | `your-password` |
| `DB_SSL` | Enable SSL | `true` (required for Supabase) |
| `JWT_SECRET` | JWT signing secret | Any long random string |
| `JWT_EXPIRES_IN` | Token lifetime | `7d` |
| `BCRYPT_SALT_ROUNDS` | Password hash strength | `12` |
| `EMAIL_HOST` | Mail server (SMTP) | `smtp.example.com` |
| `EMAIL_PORT` | `587` switches to encryption before signing in, `465` is encrypted from the start | `587` |
| `EMAIL_USER` | Mail server user | `your_email@example.com` |
| `EMAIL_PASSWORD` | Mail server password | `your-password` |
| `EMAIL_FROM` | Sender of the emails | `noreply@ucrp.edu` |

> **Supabase users:** Get connection details from  
> Dashboard → Project Settings → Database → Session Pooler tab

> **Behind a proxy** (nginx, or most hosting services): set `TRUST_PROXY`, usually to `1`. Without it every visitor seems to have the proxy's address, and they all share one limit on failed sign-ins.

### Frontend

```bash
cd frontend
cp .env.example .env
```

Open `frontend/.env` and set:

| Variable | Description | Example |
|----------|-------------|---------|
| `VITE_API_URL` | Backend API base URL | `http://localhost:5000/api` |

---

## 3. Run database migrations

Creates all tables in your PostgreSQL database.

```bash
cd backend
npm run migrate
```

Expected output:
```
Running migration: 001_initial_schema.sql
PostgreSQL connected
Done: 001_initial_schema.sql
Running migration: 002_full_schema.sql
Done: 002_full_schema.sql
Running migration: 003_school_faculties.sql
Done: 003_school_faculties.sql
Running migration: 004_protect_links_and_recount_seats.sql
Done: 004_protect_links_and_recount_seats.sql
Running migration: 005_rejection_reasons_and_sessions.sql
Done: 005_rejection_reasons_and_sessions.sql
All migrations completed
```

---

## 4. Start the development servers

Open two terminals:

**Terminal 1 — Backend**
```bash
cd backend
npm run dev
```
Server starts on `http://localhost:5000`

**Terminal 2 — Frontend**
```bash
cd frontend
npm run dev
```
App opens on `http://localhost:3000`

---

## 5. Create the first admin

Public sign-up only creates students, so create the first admin from the command line:

```bash
cd backend
npm run create-admin
```

It asks for a name, email and password. To run it without a terminal, set `ADMIN_NAME`, `ADMIN_EMAIL` and `ADMIN_PASSWORD` instead.

Then sign in at `http://localhost:3000/login`. Admins create faculty, advisor and other admin accounts on the Users page.

---

## Project Structure

```
course-registration/
│
├── backend/
│   ├── migrations/              # SQL files — run in order
│   │   ├── 001_initial_schema.sql
│   │   ├── 002_full_schema.sql
│   │   ├── 003_school_faculties.sql
│   │   ├── 004_protect_links_and_recount_seats.sql
│   │   └── 005_rejection_reasons_and_sessions.sql
│   ├── src/
│   │   ├── config/
│   │   │   ├── createAdmin.js   # Creates an admin account
│   │   │   ├── db.js            # PostgreSQL connection pool
│   │   │   ├── migrate.js       # Migration runner
│   │   │   └── transaction.js   # Runs several queries as one, or none of them
│   │   ├── controllers/
│   │   │   └── authController.js
│   │   ├── middleware/
│   │   │   ├── auth.js          # JWT authenticate + authorize
│   │   │   ├── rateLimits.js    # Limits on failed sign-ins and reset links
│   │   │   └── validators.js    # Input checks shared by the routes
│   │   ├── models/
│   │   │   ├── userModel.js
│   │   │   └── passwordResetModel.js
│   │   ├── routes/
│   │   │   └── auth.js
│   │   ├── app.js               # Express app
│   │   └── server.js            # Entry point
│   ├── .env                     # Local secrets (git-ignored)
│   └── .env.example             # Commit this, not .env
│
├── frontend/
│   ├── src/
│   │   ├── components/
│   │   │   └── ProtectedRoute.jsx
│   │   ├── context/
│   │   │   └── AuthContext.jsx  # login / logout / user state
│   │   ├── pages/
│   │   │   ├── Login.jsx
│   │   │   ├── ForgotPassword.jsx
│   │   │   ├── ResetPassword.jsx
│   │   │   └── Auth.module.css
│   │   ├── services/
│   │   │   └── api.js           # Axios client (auto-injects token)
│   │   ├── App.jsx              # All routes + AuthProvider
│   │   ├── main.jsx
│   │   └── index.css
│   ├── .env                     # Local env vars (git-ignored)
│   └── .env.example
│
└── docs/
    ├── API.md                   # Endpoint reference
    ├── DATABASE.md              # Schema reference
    └── SETUP.md                 # This file
```

---

## Available Scripts

### Backend

| Command | Description |
|---------|-------------|
| `npm run dev` | Start with nodemon (auto-reload) |
| `npm start` | Start without auto-reload |
| `npm run migrate` | Run all migrations (safe to repeat) |
| `npm run create-admin` | Create an admin account |
| `npm test` | Run all test suites |

### Frontend

| Command | Description |
|---------|-------------|
| `npm run dev` | Vite dev server (port 3000) |
| `npm run build` | Production build → `dist/` |
| `npm run preview` | Preview production build locally |
