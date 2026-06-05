# UCRP API Documentation

**Base URL:** `http://localhost:5000/api`  
**Format:** All requests and responses use `application/json`

---

## Contents

1. [Authentication Header](#authentication-header)
2. [Error Formats](#error-formats)
3. [Status Codes](#status-codes)
4. [Health Check](#health-check)
5. [Auth](#auth--ucrp-3-4-5)
6. [Courses — Student View](#courses--student-view-ucrp-6)
7. [Registrations](#registrations-ucrp-7-8-9)
8. [Faculty — Courses](#faculty--courses-ucrp-10-12)
9. [Faculty — Open Courses (Offerings)](#faculty--open-courses-ucrp-10-11-17-18)
10. [Advisor — Students](#advisor--students-ucrp-14)
11. [Advisor — Approvals](#advisor--approvals-ucrp-13)
12. [Admin — Users](#admin--users-ucrp-15)
13. [Admin — Statistics](#admin--statistics-ucrp-16)
14. [Admin — Assignments](#admin--assignments)
15. [Role Access Matrix](#role-access-matrix)
16. [Frontend Routes](#frontend-routes)

---

## Authentication Header

Every protected route requires a JWT in the `Authorization` header:

```
Authorization: Bearer <token>
```

Tokens are issued on `/auth/login` and `/auth/register`. They expire after 7 days (configurable via `JWT_EXPIRES_IN` in `.env`).

---

## Error Formats

**Standard error**
```json
{ "error": "Human-readable message" }
```

**Validation error** (400)
```json
{
  "errors": [
    { "path": "email", "msg": "Valid email required", "value": "notanemail" }
  ]
}
```

**Prerequisite error** (422)
```json
{
  "error": "Missing prerequisites",
  "missing": ["CS101 — Introduction to Computer Science"]
}
```

**Schedule conflict error** (422)
```json
{
  "error": "Schedule conflict",
  "conflicts": ["CS201 on Monday"]
}
```

**Room conflict error** (409)
```json
{
  "error": "Room conflict detected",
  "conflicts": ["CS101 uses A101 on Monday 09:00:00–10:30:00"]
}
```

---

## Status Codes

| Code | Meaning |
|------|---------|
| `200` | OK |
| `201` | Created |
| `400` | Validation error or bad request |
| `401` | Missing or invalid JWT |
| `403` | Authenticated but wrong role |
| `404` | Resource not found |
| `409` | Conflict (duplicate, full capacity, room clash) |
| `422` | Business rule violation (prereqs, schedule conflict) |
| `500` | Server error |

---

## Health Check

### `GET /api/health`
Public — no token required.

**Response `200`**
```json
{
  "status": "OK",
  "message": "UCRP API is running",
  "env": "development"
}
```

---

## Auth — `UCRP-3, 4, 5`

### `POST /api/auth/register`
Creates a new user account.

**Body**
```json
{
  "name":     "Alice Mensah",
  "email":    "alice@university.edu",
  "password": "secret123",
  "role":     "student"
}
```

| Field | Required | Rules |
|-------|----------|-------|
| `name` | ✅ | Non-empty string |
| `email` | ✅ | Valid email format |
| `password` | ✅ | Min 6 characters |
| `role` | ❌ | `student` \| `faculty` \| `advisor` \| `admin` (default: `student`) |

**Response `201`**
```json
{
  "token": "eyJhbGci...",
  "user": { "id": 1, "name": "Alice Mensah", "email": "alice@university.edu", "role": "student" }
}
```

**Errors:** `400` validation · `409` email already registered

---

### `POST /api/auth/login`
Authenticates a user and returns a JWT.

**Body**
```json
{ "email": "alice@university.edu", "password": "secret123" }
```

**Response `200`**
```json
{
  "token": "eyJhbGci...",
  "user": { "id": 1, "name": "Alice Mensah", "email": "alice@university.edu", "role": "student" }
}
```

**Errors:** `401` invalid credentials · `401` deactivated account

---

### `GET /api/auth/me`
Returns the authenticated user's profile.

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

**Errors:** `401` no/invalid token

---

### `POST /api/auth/forgot-password`
Generates a reset token and sends it by email.  
Always returns `200` — prevents email enumeration.  
In `development` mode the token is returned in the response body for testing.

**Body**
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
Consumes a reset token (expires in 1 hour, single-use) and sets a new password.

**Body**
```json
{ "token": "a3f9c2...", "password": "newpassword123" }
```

**Response `200`**
```json
{ "message": "Password reset successfully" }
```

**Errors:** `400` token invalid / expired / already used

---

## Courses — Student View `UCRP-6`

### `GET /api/courses`
Lists all courses with their active offerings and schedules.

**Headers:** `Authorization: Bearer <token>` (any role)

**Query params (all optional)**

| Param | Type | Example |
|-------|------|---------|
| `search` | string | `?search=math` — matches name or code |
| `departmentId` | integer | `?departmentId=3` |
| `semester` | string | `?semester=Fall` |

**Response `200`**
```json
{
  "courses": [
    {
      "id": 1,
      "code": "CS101",
      "name": "Introduction to Computer Science",
      "description": "...",
      "credits": 3,
      "department": "Computer Science",
      "offerings": [
        {
          "id": 5,
          "semester": "Fall",
          "academic_year": 2026,
          "faculty": "Dr. John Doe",
          "max_enrollment": 30,
          "current_enrollment": 12,
          "spots_left": 18,
          "schedules": [
            { "day": "Monday", "start_time": "09:00:00", "end_time": "10:30:00", "room": "A101" }
          ]
        }
      ]
    }
  ]
}
```

---

### `GET /api/courses/departments`
Lists all departments (for filter dropdowns).

**Response `200`**
```json
{ "departments": [{ "id": 1, "name": "Computer Science", "code": "CS" }] }
```

---

### `GET /api/courses/:id`
Returns a single course with prerequisites and all offerings.

**Response `200`**
```json
{
  "course": {
    "id": 2,
    "code": "CS201",
    "name": "Data Structures",
    "credits": 3,
    "department": "Computer Science",
    "prerequisites": [{ "id": 1, "code": "CS101", "name": "Intro to CS" }],
    "offerings": [...]
  }
}
```

**Errors:** `404` course not found

---

## Registrations `UCRP-7, 8, 9`

### `POST /api/registrations`
Registers the authenticated student for a course offering.  
Access: **student only**

The system validates in order:
1. Offering exists and is `active`
2. Enrollment capacity (atomic seat claim — race-condition safe)
3. Not already registered for this offering
4. All prerequisites completed (approved registrations)
5. No timetable conflicts with existing pending/approved registrations

**Body**
```json
{ "offering_id": 5 }
```

**Response `201`**
```json
{
  "message": "Registration submitted — pending advisor approval",
  "registration": {
    "id": 12,
    "student_id": 3,
    "offering_id": 5,
    "status": "pending",
    "registered_at": "2026-05-13T10:00:00.000Z"
  }
}
```

**Errors:**
- `400` — `offering_id` not a valid integer
- `404` — offering not found or not active
- `409` — course is full
- `409` — already registered (with current status)
- `422` — missing prerequisites (lists them)
- `422` — schedule conflict (lists conflicting courses)

---

### `GET /api/registrations/my`
Returns all of the authenticated student's registrations.  
Access: **student only**

**Response `200`**
```json
{
  "registrations": [
    {
      "id": 12,
      "status": "pending",
      "registered_at": "2026-05-13T10:00:00.000Z",
      "course_id": 1,
      "code": "CS101",
      "name": "Intro to CS",
      "credits": 3,
      "offering_id": 5,
      "semester": "Fall",
      "academic_year": 2026,
      "faculty": "Dr. John Doe",
      "schedules": [
        { "day": "Monday", "start_time": "09:00:00", "end_time": "10:30:00", "room": "A101" }
      ]
    }
  ]
}
```

> `status` values: `pending` · `approved` · `rejected` · `dropped`

---

### `GET /api/registrations/timetable`
Returns the student's timetable (only `pending` and `approved` registrations).  
Access: **student only**

**Response `200`**
```json
{
  "timetable": [
    {
      "id": 12,
      "status": "approved",
      "code": "CS101",
      "name": "Intro to CS",
      "credits": 3,
      "semester": "Fall",
      "academic_year": 2026,
      "faculty": "Dr. John Doe",
      "schedules": [
        { "day": "Monday", "start_time": "09:00:00", "end_time": "10:30:00", "room": "A101" }
      ]
    }
  ]
}
```

---

### `PATCH /api/registrations/:id/drop`
Drops a registration (only `pending` or `approved` can be dropped).  
Access: **student only** — students can only drop their own registrations.  
Automatically decrements the offering's enrollment count.

**Response `200`**
```json
{
  "message": "Course dropped successfully",
  "registration": { "id": 12, "status": "dropped", ... }
}
```

**Errors:** `404` — registration not found, already dropped, or belongs to another student

---

## Faculty — Courses `UCRP-10, 12`

All faculty routes require `Authorization: Bearer <token>` with role `faculty` or `admin`.

### `GET /api/faculty/courses`
Lists all courses created by the authenticated faculty member.

**Response `200`**
```json
{
  "courses": [
    {
      "id": 1, "code": "CS101", "name": "Intro to CS", "credits": 3,
      "department": "Computer Science",
      "offering_count": 2,
      "prerequisites": []
    }
  ]
}
```

---

### `GET /api/faculty/courses/:id`
Returns a single course (must be owned by the faculty member) with prerequisites and offerings.

**Errors:** `404` — course not found or not owned by you

---

### `POST /api/faculty/courses`
Creates a new course.

**Body**
```json
{
  "code": "CS101",
  "name": "Introduction to Computer Science",
  "description": "Optional description",
  "credits": 3,
  "department_id": 1
}
```

| Field | Required | Rules |
|-------|----------|-------|
| `code` | ✅ | Unique, converted to uppercase |
| `name` | ✅ | Non-empty |
| `credits` | ✅ | Integer ≥ 1 |
| `description` | ❌ | Free text |
| `department_id` | ❌ | Valid department ID |

**Response `201`**
```json
{ "message": "Course created", "course": { "id": 1, "code": "CS101", ... } }
```

**Errors:** `409` — course code already exists

---

### `PUT /api/faculty/courses/:id`
Updates a course (must be owned by the faculty member).

**Body** (all fields optional)
```json
{ "name": "New Name", "description": "...", "credits": 4, "department_id": 2 }
```

---

### `POST /api/faculty/courses/:id/prerequisites`
Adds a prerequisite to a course.

**Body**
```json
{ "prerequisite_id": 1 }
```

**Errors:** `400` — course cannot be its own prerequisite · `404` — prerequisite course not found

---

### `DELETE /api/faculty/courses/:id/prerequisites/:prereqId`
Removes a prerequisite from a course.

**Response `200`**
```json
{ "message": "Prerequisite removed" }
```

---

### `GET /api/faculty/catalog`
Lists all courses in the system (for prerequisite picker).  
Access: any authenticated user.

**Response `200`**
```json
{ "courses": [{ "id": 1, "code": "CS101", "name": "Intro to CS", "credits": 3 }] }
```

---

## Faculty — Open Courses `UCRP-10, 11, 17, 18`

### `GET /api/faculty/offerings`
Lists all course offerings taught by the authenticated faculty member, including their schedules.

**Response `200`**
```json
{
  "offerings": [
    {
      "id": 5,
      "course_id": 1, "code": "CS101", "name": "Intro to CS", "credits": 3,
      "semester": "Fall", "academic_year": 2026,
      "max_enrollment": 30, "current_enrollment": 12, "status": "active",
      "schedules": [
        { "id": 3, "day": "Monday", "start_time": "09:00:00", "end_time": "10:30:00", "room": "A101" }
      ]
    }
  ]
}
```

---

### `POST /api/faculty/offerings`
Creates a new course offering. The faculty member must own the course.

**Body**
```json
{
  "course_id": 1,
  "semester": "Fall",
  "academic_year": 2026,
  "max_enrollment": 30
}
```

| Field | Required | Rules |
|-------|----------|-------|
| `course_id` | ✅ | Must be a course you created |
| `semester` | ✅ | `Fall` \| `Spring` \| `Summer` |
| `academic_year` | ✅ | Integer ≥ 2000 |
| `max_enrollment` | ✅ | Integer ≥ 1 |

**Response `201`**
```json
{ "message": "Offering created", "offering": { "id": 5, ... } }
```

---

### `PUT /api/faculty/offerings/:id`
Updates enrollment capacity or status of an offering.

**Body** (all fields optional)
```json
{ "max_enrollment": 35, "status": "cancelled" }
```

> `status` values: `active` · `cancelled` · `completed`

---

### `POST /api/faculty/offerings/:id/schedules`
Adds a time slot to an offering.  
Checks for room conflicts with other active offerings at the same time. `UCRP-18`

**Body**
```json
{
  "day_of_week": "Monday",
  "start_time":  "09:00",
  "end_time":    "10:30",
  "room":        "A101"
}
```

| Field | Required | Rules |
|-------|----------|-------|
| `day_of_week` | ✅ | `Monday`–`Saturday` |
| `start_time` | ✅ | `HH:MM` format |
| `end_time` | ✅ | `HH:MM` format, must be after start |
| `room` | ❌ | If provided, room-conflict check runs |

**Response `201`**
```json
{ "message": "Schedule added", "schedule": { "id": 3, "day_of_week": "Monday", ... } }
```

**Errors:** `409` — room conflict (lists the conflicting offering)

---

### `DELETE /api/faculty/offerings/:id/schedules/:scheduleId`
Removes a schedule slot. Faculty member must own the offering.

**Response `200`**
```json
{ "message": "Schedule removed" }
```

---

## Advisor — Students `UCRP-14`

All advisor routes require role `advisor` or `admin`.

### `GET /api/advisor/students`
Lists students assigned to the authenticated advisor.

**Query params (optional)**

| Param | Example |
|-------|---------|
| `search` | `?search=alice` — matches name or email |

**Response `200`**
```json
{
  "students": [
    {
      "id": 3, "name": "Alice Mensah", "email": "alice@university.edu",
      "is_active": true,
      "pending_count": 2,
      "approved_count": 1,
      "total_registrations": 3
    }
  ]
}
```

---

### `GET /api/advisor/students/:studentId/history`
Returns a student's full registration history (student must be assigned to this advisor).

**Response `200`**
```json
{
  "history": [
    {
      "id": 12, "status": "approved", "registered_at": "...",
      "code": "CS101", "course_name": "Intro to CS", "credits": 3,
      "semester": "Fall", "academic_year": 2026,
      "faculty": "Dr. John Doe",
      "schedules": [...]
    }
  ]
}
```

**Errors:** `403` — student not assigned to you

---

### `POST /api/advisor/students`
Self-assigns a student to the authenticated advisor.

**Body**
```json
{ "student_id": 3 }
```

**Response `200`**
```json
{ "message": "Alice Mensah assigned to you", "student": { ... } }
```

**Errors:** `404` — user not found or not a student

---

### `DELETE /api/advisor/students/:studentId`
Removes a student from the advisor's list.

**Response `200`**
```json
{ "message": "Student unassigned" }
```

---

## Advisor — Approvals `UCRP-13`

### `GET /api/advisor/approvals/pending`
Lists all pending enrollment requests for the advisor's assigned students.

**Response `200`**
```json
{
  "approvals": [
    {
      "id": 12, "status": "pending", "registered_at": "...",
      "student_id": 3, "student_name": "Alice Mensah", "student_email": "alice@university.edu",
      "code": "CS101", "course_name": "Intro to CS",
      "semester": "Fall", "academic_year": 2026,
      "faculty": "Dr. John Doe",
      "schedules": [...]
    }
  ]
}
```

---

### `GET /api/advisor/approvals/all`
Returns the full approval history (all statuses) for the advisor's students.

**Response `200`**
```json
{
  "approvals": [
    {
      "id": 12, "status": "approved", "registered_at": "...", "updated_at": "...",
      "student_name": "Alice Mensah", "student_email": "...",
      "code": "CS101", "course_name": "Intro to CS",
      "semester": "Fall", "academic_year": 2026
    }
  ]
}
```

---

### `PATCH /api/advisor/approvals/:id/approve`
Approves a pending registration. Student must be assigned to this advisor.  
Sends an approval confirmation email to the student.

**Response `200`**
```json
{ "message": "Registration approved", "registration": { "id": 12, "status": "approved", ... } }
```

**Errors:** `404` — registration not found, not pending, or student not assigned to you

---

### `PATCH /api/advisor/approvals/:id/reject`
Rejects a pending registration with an optional reason.  
Sends a rejection email to the student.

**Body** (optional)
```json
{ "reason": "Prerequisites not completed" }
```

**Response `200`**
```json
{ "message": "Registration rejected", "registration": { "id": 12, "status": "rejected", ... } }
```

**Errors:** `404` — registration not found, not pending, or student not assigned to you

---

## Admin — Users `UCRP-15`

All admin routes require role `admin`.

### `GET /api/admin/users`
Lists all users with registration counts.

**Query params (all optional)**

| Param | Example |
|-------|---------|
| `search` | `?search=alice` — matches name or email |
| `role` | `?role=student` |
| `is_active` | `?is_active=true` or `?is_active=false` |

**Response `200`**
```json
{
  "users": [
    {
      "id": 3, "name": "Alice Mensah", "email": "alice@university.edu",
      "role": "student", "is_active": true,
      "registration_count": 4,
      "created_at": "2026-05-01T00:00:00.000Z"
    }
  ]
}
```

---

### `GET /api/admin/users/:id`
Returns a single user by ID.

**Errors:** `404` — user not found

---

### `POST /api/admin/users`
Creates a new user account (admin action).

**Body**
```json
{ "name": "Bob Smith", "email": "bob@university.edu", "password": "pass123", "role": "faculty" }
```

**Errors:** `409` — email already registered · `400` — validation

---

### `PUT /api/admin/users/:id`
Updates a user's name, role, or active status.

**Body** (all optional)
```json
{ "name": "New Name", "role": "advisor", "is_active": true }
```

**Errors:** `400` — cannot modify your own account via this endpoint · `404` — user not found

---

### `PATCH /api/admin/users/:id/deactivate`
Soft-deletes a user (sets `is_active = false`). Deactivated users cannot log in.

**Errors:** `400` — cannot deactivate your own account

---

### `PATCH /api/admin/users/:id/reactivate`
Restores a deactivated user.

---

## Admin — Statistics `UCRP-16`

### `GET /api/admin/stats`
Returns system-wide registration statistics.

**Response `200`**
```json
{
  "stats": {
    "users": [
      { "role": "admin",   "count": "1", "active": "1" },
      { "role": "advisor", "count": "3", "active": "3" },
      { "role": "faculty", "count": "5", "active": "5" },
      { "role": "student", "count": "42","active": "40" }
    ],
    "registrations": [
      { "status": "approved", "count": "35" },
      { "status": "dropped",  "count": "4"  },
      { "status": "pending",  "count": "12" },
      { "status": "rejected", "count": "2"  }
    ],
    "top_courses": [
      {
        "code": "CS101", "name": "Intro to CS",
        "semester": "Fall", "academic_year": 2026,
        "current_enrollment": 28, "max_enrollment": 30
      }
    ],
    "recent_activity": [
      {
        "id": 45, "status": "approved", "updated_at": "...",
        "student": "Alice Mensah", "code": "CS101", "course": "Intro to CS"
      }
    ]
  }
}
```

---

## Admin — Assignments

### `GET /api/admin/advisors`
Lists all active advisors with their assigned student count.

**Response `200`**
```json
{
  "advisors": [
    { "id": 2, "name": "Dr. Sarah Kim", "email": "sarah@university.edu", "student_count": 8 }
  ]
}
```

---

### `GET /api/admin/students/unassigned`
Lists active students who have not been assigned to any advisor.

**Response `200`**
```json
{
  "students": [
    { "id": 5, "name": "Bob Smith", "email": "bob@university.edu" }
  ]
}
```

---

### `POST /api/admin/assignments`
Assigns a student to an advisor. Idempotent — calling it twice is safe.

**Body**
```json
{ "advisor_id": 2, "student_id": 5 }
```

**Response `200`**
```json
{ "message": "Student assigned to advisor" }
```

---

## Role Access Matrix

| Endpoint group | student | faculty | advisor | admin |
|---------------|---------|---------|---------|-------|
| `GET /api/courses` | ✅ | ✅ | ✅ | ✅ |
| `POST /api/registrations` | ✅ | ❌ | ❌ | ❌ |
| `GET /api/registrations/my` | ✅ | ❌ | ❌ | ❌ |
| `PATCH /api/registrations/:id/drop` | ✅ | ❌ | ❌ | ❌ |
| `GET /api/faculty/courses` | ❌ | ✅ | ❌ | ✅ |
| `POST /api/faculty/courses` | ❌ | ✅ | ❌ | ✅ |
| `POST /api/faculty/offerings` | ❌ | ✅ | ❌ | ✅ |
| `POST /api/faculty/offerings/:id/schedules` | ❌ | ✅ | ❌ | ✅ |
| `GET /api/advisor/students` | ❌ | ❌ | ✅ | ✅ |
| `GET /api/advisor/approvals/pending` | ❌ | ❌ | ✅ | ✅ |
| `PATCH /api/advisor/approvals/:id/approve` | ❌ | ❌ | ✅ | ✅ |
| `GET /api/admin/users` | ❌ | ❌ | ❌ | ✅ |
| `GET /api/admin/stats` | ❌ | ❌ | ❌ | ✅ |
| `POST /api/admin/assignments` | ❌ | ❌ | ❌ | ✅ |

---

## Frontend Routes

| Path | Page | Role |
|------|------|------|
| `/login` | Login | Public |
| `/register` | Register | Public |
| `/forgot-password` | Forgot password | Public |
| `/reset-password?token=…` | Reset password | Public |
| `/student/courses` | Browse & register for courses | `student` |
| `/student/registrations` | My registrations + drop | `student` |
| `/student/timetable` | Weekly timetable grid | `student` |
| `/faculty/courses` | My courses + prerequisites | `faculty` |
| `/faculty/open-courses` | Open courses (offerings + schedules) | `faculty` |
| `/advisor/approvals` | Pending approvals + history | `advisor` |
| `/advisor/students` | Assigned students + history | `advisor` |
| `/admin/dashboard` | Stats, top courses, activity log | `admin` |
| `/admin/users` | Create / manage all users | `admin` |
| `/admin/assignments` | Assign students to advisors | `admin` |
| `/unauthorized` | 403 page | Public |
