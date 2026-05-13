const { Router } = require('express');
const { getCourses, getCourse, getDepartments } = require('../controllers/courseController');
const { authenticate } = require('../middleware/auth');

const router = Router();

router.get('/',             authenticate, getCourses);
router.get('/departments',  authenticate, getDepartments);
router.get('/:id',          authenticate, getCourse);

module.exports = router;
