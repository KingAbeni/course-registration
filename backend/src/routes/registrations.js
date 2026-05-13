const { Router } = require('express');
const { body } = require('express-validator');
const { register, getMyRegistrations, getTimetable, drop } = require('../controllers/registrationController');
const { authenticate, authorize } = require('../middleware/auth');

const router = Router();

// Student only
router.post('/', authenticate, authorize('student'), [
  body('offering_id').isInt({ min: 1 }).withMessage('Valid offering ID required'),
], register);

router.get('/my',        authenticate, authorize('student'), getMyRegistrations);
router.get('/timetable', authenticate, authorize('student'), getTimetable);
router.patch('/:id/drop', authenticate, authorize('student'), drop);

module.exports = router;
