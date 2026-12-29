const { Router } = require('express');
const { getSchoolFaculties, getDepartments } = require('../controllers/courseController');
const { idFilter } = require('../middleware/validators');

const router = Router();

router.get('/school-faculties', getSchoolFaculties);
router.get('/departments',      idFilter('schoolFacultyId', 'Invalid faculty'), getDepartments);

module.exports = router;
