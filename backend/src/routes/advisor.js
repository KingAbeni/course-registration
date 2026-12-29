const { Router } = require('express');
const { body } = require('express-validator');
const ctrl = require('../controllers/advisorController');
const { authenticate, authorize } = require('../middleware/auth');
const { id, checkIdParam } = require('../middleware/validators');

const router = Router();
const isAdvisor = [authenticate, authorize('advisor', 'admin')];

router.param('id', checkIdParam);
router.param('studentId', checkIdParam);

// Students
router.get('/students',                    ...isAdvisor, ctrl.getAssignedStudents);
router.get('/students/:studentId/history', ...isAdvisor, ctrl.getStudentHistory);
router.post('/students', ...isAdvisor, [
  id('student_id', 'Valid student ID required'),
], ctrl.assignStudent);
router.delete('/students/:studentId', ...isAdvisor, ctrl.unassignStudent);

// Approvals
router.get('/approvals/pending', ...isAdvisor, ctrl.getPendingApprovals);
router.get('/approvals/all',     ...isAdvisor, ctrl.getAllApprovals);
router.patch('/approvals/:id/approve', ...isAdvisor, ctrl.approve);
router.patch('/approvals/:id/reject',  ...isAdvisor, [
  body('reason').optional({ values: 'null' }).trim()
    .isLength({ max: 500 }).withMessage('Reason can be at most 500 characters'),
], ctrl.reject);

module.exports = router;
