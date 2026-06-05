const { Router } = require('express');
const { body } = require('express-validator');
const ctrl = require('../controllers/adminController');
const { authenticate, authorize } = require('../middleware/auth');

const router = Router();
const isAdmin = [authenticate, authorize('admin')];

// ── Users (UCRP-15) ───────────────────────────────────────────────────────────
router.get('/users',     ...isAdmin, ctrl.getUsers);
router.get('/users/:id', ...isAdmin, ctrl.getUser);
router.post('/users', ...isAdmin, [
  body('name').trim().notEmpty(),
  body('email').isEmail().normalizeEmail(),
  body('password').isLength({ min: 6 }),
  body('role').isIn(['student','faculty','advisor','admin']),
], ctrl.createUser);
router.put('/users/:id', ...isAdmin, [
  body('role').optional().isIn(['student','faculty','advisor','admin']),
  body('is_active').optional().isBoolean(),
], ctrl.updateUser);
router.patch('/users/:id/deactivate',  ...isAdmin, ctrl.deactivateUser);
router.patch('/users/:id/reactivate',  ...isAdmin, ctrl.reactivateUser);
router.patch('/users/:id/department',  ...isAdmin, [
  body('department_id').optional({ nullable: true }).isInt({ min: 1 }),
], ctrl.setUserDepartment);

// ── Stats (UCRP-16) ───────────────────────────────────────────────────────────
router.get('/stats', ...isAdmin, ctrl.getStats);

// ── Advisor assignments ───────────────────────────────────────────────────────
router.get('/advisors',            ...isAdmin, ctrl.getAdvisors);
router.get('/students/unassigned', ...isAdmin, ctrl.getUnassignedStudents);
router.post('/assignments', ...isAdmin, [
  body('advisor_id').isInt({ min: 1 }),
  body('student_id').isInt({ min: 1 }),
], ctrl.assignStudentToAdvisor);

// ── School Faculties ──────────────────────────────────────────────────────────
router.get('/school-faculties',      ...isAdmin, ctrl.getSchoolFaculties);
router.post('/school-faculties', ...isAdmin, [
  body('name').trim().notEmpty().withMessage('Name required'),
  body('code').trim().notEmpty().withMessage('Code required'),
], ctrl.createSchoolFaculty);
router.put('/school-faculties/:id',  ...isAdmin, ctrl.updateSchoolFaculty);
router.delete('/school-faculties/:id', ...isAdmin, ctrl.deleteSchoolFaculty);

// ── Departments ───────────────────────────────────────────────────────────────
router.get('/departments',      ...isAdmin, ctrl.getDepartments);
router.post('/departments', ...isAdmin, [
  body('name').trim().notEmpty().withMessage('Name required'),
  body('code').trim().notEmpty().withMessage('Code required'),
  body('school_faculty_id').isInt({ min: 1 }).withMessage('Faculty is required'),
], ctrl.createDepartment);
router.put('/departments/:id',    ...isAdmin, ctrl.updateDepartment);
router.delete('/departments/:id', ...isAdmin, ctrl.deleteDepartment);

module.exports = router;
