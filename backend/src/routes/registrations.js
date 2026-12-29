const { Router } = require('express');
const { register, getMyRegistrations, getTimetable, drop } = require('../controllers/registrationController');
const { authenticate, authorize } = require('../middleware/auth');
const { id, checkIdParam } = require('../middleware/validators');

const router = Router();

router.param('id', checkIdParam);

// Student only
router.post('/', authenticate, authorize('student'), [
  id('offering_id', 'Valid offering ID required'),
], register);

router.get('/my',        authenticate, authorize('student'), getMyRegistrations);
router.get('/timetable', authenticate, authorize('student'), getTimetable);
router.patch('/:id/drop', authenticate, authorize('student'), drop);

module.exports = router;
