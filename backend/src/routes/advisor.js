const { Router } = require('express');
const { body } = require('express-validator');
const ctrl = require('../controllers/advisorController');
const { authenticate, authorize } = require('../middleware/auth');

const router = Router();
const isAdvisor = [authenticate, authorize('advisor', 'admin')];

// Students
router.get('/students',                    ...isAdvisor, ctrl.getAssignedStudents);
router.get('/students/:studentId/history', ...isAdvisor, ctrl.getStudentHistory);
router.post('/students', ...isAdvisor, [
  body('student_id').isInt({ min: 1 }).withMessage('Valid student ID required'),
], ctrl.assignStudent);
router.delete('/students/:studentId', ...isAdvisor, ctrl.unassignStudent);

// Approvals
router.get('/approvals/pending', ...isAdvisor, ctrl.getPendingApprovals);
router.get('/approvals/all',     ...isAdvisor, ctrl.getAllApprovals);
router.patch('/approvals/:id/approve', ...isAdvisor, ctrl.approve);
router.patch('/approvals/:id/reject',  ...isAdvisor, [
  body('reason').optional().trim(),
], ctrl.reject);

module.exports = router;
