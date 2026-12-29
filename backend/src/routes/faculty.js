const { Router } = require('express');
const { body } = require('express-validator');
const ctrl = require('../controllers/facultyController');
const { authenticate, authorize } = require('../middleware/auth');
const { MAX_SMALLINT, SEMESTERS, text, id, checkIdParam } = require('../middleware/validators');

const router = Router();
const isFaculty = [authenticate, authorize('faculty', 'admin')];
const credits = () =>
  body('credits').isInt({ min: 1, max: MAX_SMALLINT }).withMessage(`Credits must be between 1 and ${MAX_SMALLINT}`);
const maxEnrollment = () =>
  body('max_enrollment').isInt({ min: 1, max: MAX_SMALLINT })
    .withMessage(`Enrollment limit must be between 1 and ${MAX_SMALLINT}`);
const allowClashes = () =>
  body('allow_clashes').optional().isBoolean({ strict: true }).withMessage('allow_clashes must be true or false');
const isTime = /^([01]\d|2[0-3]):[0-5]\d$/;

router.param('id', checkIdParam);
router.param('prereqId', checkIdParam);
router.param('scheduleId', checkIdParam);

// ── Course catalog (read-only, any authenticated user) ────────────────────────
router.get('/catalog',            authenticate,  ctrl.getAllCourses);
router.get('/department-courses', ...isFaculty,  ctrl.getDepartmentCourses);

// ── Faculty course management ─────────────────────────────────────────────────
router.get('/courses',     ...isFaculty, ctrl.getMyCourses);
router.get('/courses/:id', ...isFaculty, ctrl.getCourse);

router.post('/courses', ...isFaculty, [
  text('code', 'Course code', 20),
  text('name', 'Course name', 200),
  credits(),
  id('department_id', 'Department is required'),
], ctrl.createCourse);

router.put('/courses/:id', ...isFaculty, [
  text('name', 'Course name', 200).optional({ values: 'null' }),
  credits().optional({ values: 'null' }),
  id('department_id', 'Invalid department').optional({ values: 'null' }),
], ctrl.updateCourse);

// ── Prerequisites ─────────────────────────────────────────────────────────────
router.post('/courses/:id/prerequisites', ...isFaculty, [
  id('prerequisite_id', 'Valid prerequisite course ID required'),
], ctrl.addPrerequisite);

router.delete('/courses/:id/prerequisites/:prereqId', ...isFaculty, ctrl.removePrerequisite);

// ── Offerings ─────────────────────────────────────────────────────────────────
router.get('/offerings',     ...isFaculty, ctrl.getMyOfferings);

router.post('/offerings', ...isFaculty, [
  id('course_id', 'Valid course ID required'),
  body('semester').isIn(SEMESTERS).withMessage('Semester must be Fall, Spring or Summer'),
  body('academic_year').isInt({ min: 2000, max: 2100 }).withMessage('Year must be between 2000 and 2100'),
  maxEnrollment(),
], ctrl.createOffering);

router.put('/offerings/:id', ...isFaculty, [
  maxEnrollment().optional(),
  body('status').optional().isIn(['active','cancelled','completed']).withMessage('Invalid status'),
  allowClashes(),
], ctrl.updateOffering);

// ── Schedules (UCRP-17, 18) ───────────────────────────────────────────────────
router.post('/offerings/:id/schedules', ...isFaculty, [
  body('day_of_week').isIn(['Monday','Tuesday','Wednesday','Thursday','Friday','Saturday'])
    .withMessage('Invalid day'),
  body('start_time').matches(isTime).withMessage('Start time must be a time like 09:00'),
  body('end_time').matches(isTime).withMessage('End time must be a time like 10:30').bail()
    .custom((end, { req }) => end > req.body.start_time).withMessage('End time must be after the start time'),
  body('room').optional({ values: 'null' }).trim()
    .isLength({ max: 50 }).withMessage('Room can be at most 50 characters'),
  allowClashes(),
], ctrl.addSchedule);

router.delete('/offerings/:id/schedules/:scheduleId', ...isFaculty, ctrl.deleteSchedule);

module.exports = router;
