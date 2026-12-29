const { validationResult } = require('express-validator');
const courseModel = require('../models/courseModel');

const getSchoolFaculties = async (req, res) => {
  try {
    const faculties = await courseModel.getSchoolFaculties();
    res.json({ faculties });
  } catch (err) {
    console.error('getSchoolFaculties error:', err);
    res.status(500).json({ error: 'Server error' });
  }
};

const getCourses = async (req, res) => {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) return res.status(400).json({ errors: errors.array() });

    const { search, departmentId, semester } = req.query;
    const courses = await courseModel.getAll({ search, departmentId, semester });
    res.json({ courses });
  } catch (err) {
    console.error('getCourses error:', err);
    res.status(500).json({ error: 'Server error' });
  }
};

const getCourse = async (req, res) => {
  try {
    const course = await courseModel.getById(Number(req.params.id));
    if (!course) return res.status(404).json({ error: 'Course not found' });
    res.json({ course });
  } catch (err) {
    console.error('getCourse error:', err);
    res.status(500).json({ error: 'Server error' });
  }
};

const getDepartments = async (req, res) => {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) return res.status(400).json({ errors: errors.array() });

    const { schoolFacultyId } = req.query;
    const departments = await courseModel.getDepartments(schoolFacultyId ? Number(schoolFacultyId) : null);
    res.json({ departments });
  } catch (err) {
    console.error('getDepartments error:', err);
    res.status(500).json({ error: 'Server error' });
  }
};

module.exports = { getCourses, getCourse, getDepartments, getSchoolFaculties };
