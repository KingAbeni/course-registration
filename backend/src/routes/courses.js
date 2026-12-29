const { Router } = require('express');
const { query } = require('express-validator');
const { getCourses, getCourse, getDepartments } = require('../controllers/courseController');
const { authenticate } = require('../middleware/auth');
const { SEMESTERS, idFilter, checkIdParam } = require('../middleware/validators');

const router = Router();

router.param('id', checkIdParam);

router.get('/',             authenticate, [
  idFilter('departmentId', 'Invalid department'),
  query('semester').optional({ values: 'falsy' }).isIn(SEMESTERS)
    .withMessage('Semester must be Fall, Spring or Summer'),
], getCourses);
router.get('/departments',  authenticate, idFilter('schoolFacultyId', 'Invalid faculty'), getDepartments);
router.get('/:id',          authenticate, getCourse);

module.exports = router;
