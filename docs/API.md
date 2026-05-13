# UCRP API Documentation

**Base URL:** `http://localhost:5000/api`  
**Format:** All requests and responses use `application/json`

---

## Authentication

Protected routes require a Bearer token in the `Authorization` header:

```
Authorization: Bearer <token>
```

Tokens are returned on login and register. They expire after the period set in `JWT_EXPIRES_IN` (default 7 days).

---

## Error Response Format

All errors follow this shape:

```json
{ "error": "Human-readable message" }
```

Validation errors return:

```json
{
  "errors": [
    { "field": "email", "msg": "Valid email required" }
  ]
}
```

---

## Status Codes

| Code | Meaning |
|------|---------|
| 200 | OK |
| 201 | Created |
| 400 | Bad request / validation error |
| 401 | Unauthenticated — missing or invalid token |
| 403 | Forbidden — authenticated but wrong role |
| 404 | Not found |
| 409 | Conflict — e.g. email already registered |
| 500 | Internal server error |

---

## Health Check

### `GET /api/health`

Public. Confirms the API is running.

**Response `200`**
```json
{
  "status": "OK",
  "message": "UCRP API is running",
  "env": "development"
}
```

---

## Auth — `UCRP-3, UCRP-4, UCRP-5`

### `POST /api/auth/register`

Creates a new user account. In production this should be admin-only; in development it is open.

**Request body**
```json
{
  "name":     "Alice Mensah",
  "email":    "alice@university.edu",
  "password": "secret123",
  "role":     "student"
}
```

| Field | Type | Rules |
|-------|------|-------|
| `name` | string | Required |
| `email` | string | Required, valid email |
| `password` | string | Required, min 6 characters |
| `role` | string | Optional — `student` \| `faculty` \| `advisor` \| `admin` (default: `student`) |

**Response `201`**
```json
{
  "token": "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...",
  "user": {
    "id": 1,
    "name": "Alice Mensah",
    "email": "alice@university.edu",
    "role": "student"
  }
}
```

---

### `POST /api/auth/login`

Authenticates a user and returns a JWT.

**Request body**
```json
{
  "email":    "alice@university.edu",
  "password": "secret123"
}
```

**Response `200`**
```json
{
  "token": "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...",
  "user": {
    "id": 1,
    "name": "Alice Mensah",
    "email": "alice@university.edu",
    "role": "student"
  }
}
```

**Errors**
- `401` — Invalid credentials (wrong email or password)

---

### `GET /api/auth/me`

Returns the profile of the currently authenticated user.

**Headers:** `Authorization: Bearer <token>`

**Response `200`**
```json
{
  "user": {
    "id": 1,
    "name": "Alice Mensah",
    "email": "alice@university.edu",
    "role": "student",
    "is_active": true,
    "created_at": "2026-05-13T18:00:00.000Z"
  }
}
```

**Errors**
- `401` — No token / invalid token

---

### `POST /api/auth/forgot-password`

Generates a password reset token and (in a future epic) sends it by email.  
Always returns `200` to prevent email enumeration.  
In `development` mode, the token is included in the response for testing.

**Request body**
```json
{ "email": "alice@university.edu" }
```

**Response `200`**
```json
{
  "message": "If that email exists, a reset link has been sent.",
  "debug_token": "a3f9c2..." 
}
```

> `debug_token` is only present when `NODE_ENV=development`.

---

### `POST /api/auth/reset-password`

Consumes a valid reset token and updates the user's password.  
Tokens expire after **1 hour** and can only be used once.

**Request body**
```json
{
  "token":    "a3f9c2...",
  "password": "newpassword123"
}
```

**Response `200`**
```json
{ "message": "Password reset successfully" }
```

**Errors**
- `400` — Token missing, expired, or already used
- `400` — Password too short (< 6 chars)

---

## Role-Based Access Control — `UCRP-4`

The `authenticate` + `authorize` middleware protects all non-public routes.

### How to protect a route (backend usage)

```js
const { authenticate, authorize } = require('../middleware/auth');

// Any logged-in user
router.get('/profile', authenticate, getProfile);

// Faculty or admin only
router.post('/courses', authenticate, authorize('faculty', 'admin'), createCourse);

// Admin only
router.delete('/users/:id', authenticate, authorize('admin'), deleteUser);
```

### JWT payload structure

```json
{
  "id":    1,
  "name":  "Alice Mensah",
  "email": "alice@university.edu",
  "role":  "student",
  "iat":   1715000000,
  "exp":   1715604800
}
```

### Frontend route protection

Wrap page routes with `<ProtectedRoute roles={['student']} />`:

```jsx
<Route path="/student/*" element={
  <ProtectedRoute roles={['student']}>
    <StudentDashboard />
  </ProtectedRoute>
} />
```

Unauthenticated users are redirected to `/login`.  
Wrong-role users are redirected to `/unauthorized`.

---

## Frontend Routes

| Path | Page | Access |
|------|------|--------|
| `/login` | Login form | Public |
| `/forgot-password` | Forgot password | Public |
| `/reset-password?token=…` | Reset password | Public |
| `/student/*` | Student dashboard | `student` only |
| `/faculty/*` | Faculty dashboard | `faculty` only |
| `/advisor/*` | Advisor dashboard | `advisor` only |
| `/admin/*` | Admin dashboard | `admin` only |
| `/unauthorized` | 403 page | Public |
