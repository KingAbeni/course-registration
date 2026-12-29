const { Router } = require('express');
const { body, query } = require('express-validator');
const ctrl = require('../controllers/adminController');
const { authenticate, authorize } = require('../middleware/auth');
const { MAX_ID, text, email, newPassword, id, checkIdParam } = require('../middleware/validators');

const router = Router();
const isAdmin = [authenticate, authorize('admin')];
const role = () =>
  body('role').isIn(['student','faculty','advisor','admin']).withMessage('Invalid role');
const optional = { values: 'null' }; // null or left out: keep the current value

router.param('id', checkIdParam);

// ── Users (UCRP-15) ───────────────────────────────────────────────────────────
router.get('/users',     ...isAdmin, [
  query('page').optional().isInt({ min: 1, max: MAX_ID }).withMessage('Page must be a positive number'),
  query('limit').optional().isInt({ min: 1, max: 100 }).withMessage('Limit must be between 1 and 100'),
], ctrl.getUsers);
router.get('/users/:id', ...isAdmin, ctrl.getUser);
router.post('/users', ...isAdmin, [
  text('name', 'Name', 120),
  email(),
  newPassword(),
  role(),
], ctrl.createUser);
router.put('/users/:id', ...isAdmin, [
  text('name', 'Name', 120).optional(optional),
  role().optional(),
  body('is_active').optional().isBoolean().withMessage('is_active must be true or false'),
], ctrl.updateUser);
router.patch('/users/:id/deactivate',  ...isAdmin, ctrl.deactivateUser);
router.patch('/users/:id/reactivate',  ...isAdmin, ctrl.reactivateUser);
router.patch('/users/:id/department',  ...isAdmin, [
  id('department_id', 'Invalid department').optional({ values: 'falsy' }),
], ctrl.setUserDepartment);

// ── Stats (UCRP-16) ───────────────────────────────────────────────────────────
router.get('/stats', ...isAdmin, ctrl.getStats);

// ── Advisor assignments ───────────────────────────────────────────────────────
router.get('/advisors',            ...isAdmin, ctrl.getAdvisors);
router.get('/students/unassigned', ...isAdmin, ctrl.getUnassignedStudents);
router.post('/assignments', ...isAdmin, [
  id('advisor_id', 'Advisor is required'),
  id('student_id', 'Student is required'),
], ctrl.assignStudentToAdvisor);

// ── School Faculties ──────────────────────────────────────────────────────────
router.get('/school-faculties',      ...isAdmin, ctrl.getSchoolFaculties);
router.post('/school-faculties', ...isAdmin, [
  text('name', 'Name', 150),
  text('code', 'Code', 20),
], ctrl.createSchoolFaculty);
router.put('/school-faculties/:id',  ...isAdmin, [
  text('name', 'Name', 150).optional(optional),
  text('code', 'Code', 20).optional(optional),
], ctrl.updateSchoolFaculty);
router.delete('/school-faculties/:id', ...isAdmin, ctrl.deleteSchoolFaculty);

// ── Departments ───────────────────────────────────────────────────────────────
router.get('/departments',      ...isAdmin, ctrl.getDepartments);
router.post('/departments', ...isAdmin, [
  text('name', 'Name', 120),
  text('code', 'Code', 10),
  id('school_faculty_id', 'Faculty is required'),
], ctrl.createDepartment);
router.put('/departments/:id',    ...isAdmin, [
  text('name', 'Name', 120).optional(optional),
  text('code', 'Code', 10).optional(optional),
  id('school_faculty_id', 'Faculty is required').optional(optional),
], ctrl.updateDepartment);
router.delete('/departments/:id', ...isAdmin, ctrl.deleteDepartment);

module.exports = router;
