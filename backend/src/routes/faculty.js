const { Router } = require('express');
const { body } = require('express-validator');
const ctrl = require('../controllers/facultyController');
const { authenticate, authorize } = require('../middleware/auth');

const router = Router();
const isFaculty = [authenticate, authorize('faculty', 'admin')];

// ── Course catalog (read-only, any authenticated user) ────────────────────────
router.get('/catalog',            authenticate,  ctrl.getAllCourses);
router.get('/department-courses', ...isFaculty,  ctrl.getDepartmentCourses);

// ── Faculty course management ─────────────────────────────────────────────────
router.get('/courses',     ...isFaculty, ctrl.getMyCourses);
router.get('/courses/:id', ...isFaculty, ctrl.getCourse);

router.post('/courses', ...isFaculty, [
  body('code').trim().notEmpty().withMessage('Course code required'),
  body('name').trim().notEmpty().withMessage('Course name required'),
  body('credits').isInt({ min: 1 }).withMessage('Credits must be a positive integer'),
  body('department_id').isInt({ min: 1 }).withMessage('Department is required'),
], ctrl.createCourse);

router.put('/courses/:id', ...isFaculty, [
  body('credits').optional().isInt({ min: 1 }).withMessage('Credits must be positive'),
], ctrl.updateCourse);

// ── Prerequisites ─────────────────────────────────────────────────────────────
router.post('/courses/:id/prerequisites', ...isFaculty, [
  body('prerequisite_id').isInt({ min: 1 }).withMessage('Valid prerequisite course ID required'),
], ctrl.addPrerequisite);

router.delete('/courses/:id/prerequisites/:prereqId', ...isFaculty, ctrl.removePrerequisite);

// ── Offerings ─────────────────────────────────────────────────────────────────
router.get('/offerings',     ...isFaculty, ctrl.getMyOfferings);

router.post('/offerings', ...isFaculty, [
  body('course_id').isInt({ min: 1 }).withMessage('Valid course ID required'),
  body('semester').isIn(['Fall','Spring','Summer']).withMessage('Semester must be Fall, Spring or Summer'),
  body('academic_year').isInt({ min: 2000 }).withMessage('Valid academic year required'),
  body('max_enrollment').isInt({ min: 1 }).withMessage('Enrollment limit must be at least 1'),
], ctrl.createOffering);

router.put('/offerings/:id', ...isFaculty, [
  body('max_enrollment').optional().isInt({ min: 1 }),
  body('status').optional().isIn(['active','cancelled','completed']),
], ctrl.updateOffering);

// ── Schedules (UCRP-17, 18) ───────────────────────────────────────────────────
router.post('/offerings/:id/schedules', ...isFaculty, [
  body('day_of_week').isIn(['Monday','Tuesday','Wednesday','Thursday','Friday','Saturday'])
    .withMessage('Invalid day'),
  body('start_time').matches(/^\d{2}:\d{2}$/).withMessage('start_time must be HH:MM'),
  body('end_time').matches(/^\d{2}:\d{2}$/).withMessage('end_time must be HH:MM'),
  body('room').optional().trim(),
], ctrl.addSchedule);

router.delete('/offerings/:id/schedules/:scheduleId', ...isFaculty, ctrl.deleteSchedule);

module.exports = router;
