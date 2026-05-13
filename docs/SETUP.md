# Setup Guide

## Prerequisites

| Tool | Minimum Version |
|------|----------------|
| Node.js | 18.x |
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
| `NODE_ENV` | Environment | `development` |
| `FRONTEND_URL` | Frontend origin for CORS | `http://localhost:3000` |
| `DB_HOST` | PostgreSQL host | `aws-1-ap-southeast-1.pooler.supabase.com` |
| `DB_PORT` | PostgreSQL port | `5432` |
| `DB_NAME` | Database name | `postgres` |
| `DB_USER` | Database user | `postgres.yourprojectref` |
| `DB_PASSWORD` | Database password | `your-password` |
| `DB_SSL` | Enable SSL | `true` (required for Supabase) |
| `JWT_SECRET` | JWT signing secret | Any long random string |
| `JWT_EXPIRES_IN` | Token lifetime | `7d` |
| `BCRYPT_SALT_ROUNDS` | Password hash strength | `12` |

> **Supabase users:** Get connection details from  
> Dashboard → Project Settings → Database → Session Pooler tab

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

## 5. Create your first user

Use the register endpoint to seed an admin account:

```bash
curl -X POST http://localhost:5000/api/auth/register \
  -H "Content-Type: application/json" \
  -d '{
    "name": "Admin User",
    "email": "admin@university.edu",
    "password": "admin123",
    "role": "admin"
  }'
```

Or open `http://localhost:3000/login` in your browser.

---

## Project Structure

```
course-registration/
│
├── backend/
│   ├── migrations/              # SQL files — run in order
│   │   ├── 001_initial_schema.sql
│   │   └── 002_full_schema.sql
│   ├── src/
│   │   ├── config/
│   │   │   ├── db.js            # PostgreSQL connection pool
│   │   │   └── migrate.js       # Migration runner
│   │   ├── controllers/
│   │   │   └── authController.js
│   │   ├── middleware/
│   │   │   └── auth.js          # JWT authenticate + authorize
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
| `npm run migrate` | Run all pending migrations |

### Frontend

| Command | Description |
|---------|-------------|
| `npm run dev` | Vite dev server (port 3000) |
| `npm run build` | Production build → `dist/` |
| `npm run preview` | Preview production build locally |
