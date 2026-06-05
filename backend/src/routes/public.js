const { Router } = require('express');
const { getSchoolFaculties, getDepartments } = require('../controllers/courseController');

const router = Router();

router.get('/school-faculties', getSchoolFaculties);
router.get('/departments',      getDepartments);

module.exports = router;
