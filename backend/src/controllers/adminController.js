const bcrypt = require('bcryptjs');
const { validationResult } = require('express-validator');
const adminModel  = require('../models/adminModel');
const userModel   = require('../models/userModel');

// ── Users (UCRP-15) ───────────────────────────────────────────────────────────

const getUsers = async (req, res) => {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) return res.status(400).json({ errors: errors.array() });

    const { role, search, is_active, page, limit } = req.query;
    const isActive = is_active === 'true' ? true : is_active === 'false' ? false : undefined;
    const { users, total } = await adminModel.getUsers({
      role, search, isActive,
      page: Number(page) || 1, limit: Number(limit) || null,
    });
    res.json({ users, total });
  } catch (err) {
    console.error('getUsers:', err);
    res.status(500).json({ error: 'Server error' });
  }
};

const getUser = async (req, res) => {
  try {
    const user = await adminModel.getUserById(Number(req.params.id));
    if (!user) return res.status(404).json({ error: 'User not found' });
    res.json({ user });
  } catch (err) {
    console.error('getUser:', err);
    res.status(500).json({ error: 'Server error' });
  }
};

const createUser = async (req, res) => {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) return res.status(400).json({ errors: errors.array() });

    const { name, email, password, role } = req.body;
    const existing = await userModel.findByEmail(email);
    if (existing) return res.status(409).json({ error: 'Email already registered' });

    const saltRounds = Number(process.env.BCRYPT_SALT_ROUNDS) || 12;
    const hashed = await bcrypt.hash(password, saltRounds);
    const user = await userModel.create({ name, email, password: hashed, role });
    res.status(201).json({ message: 'User created', user });
  } catch (err) {
    // findByEmail above only looks at active accounts
    if (err.code === '23505')
      return res.status(409).json({ error: 'Email already registered. If the account is inactive, reactivate it instead.' });
    console.error('createUser:', err);
    res.status(500).json({ error: 'Server error' });
  }
};

const updateUser = async (req, res) => {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) return res.status(400).json({ errors: errors.array() });

    if (Number(req.params.id) === req.user.id)
      return res.status(400).json({ error: 'You cannot modify your own account here' });

    const user = await adminModel.updateUser(Number(req.params.id), req.body);
    if (!user) return res.status(404).json({ error: 'User not found' });
    res.json({ message: 'User updated', user });
  } catch (err) {
    console.error('updateUser:', err);
    res.status(500).json({ error: 'Server error' });
  }
};

const deactivateUser = async (req, res) => {
  try {
    if (Number(req.params.id) === req.user.id)
      return res.status(400).json({ error: 'You cannot deactivate your own account' });

    const user = await adminModel.updateUser(Number(req.params.id), { is_active: false });
    if (!user) return res.status(404).json({ error: 'User not found' });
    res.json({ message: 'User deactivated', user });
  } catch (err) {
    console.error('deactivateUser:', err);
    res.status(500).json({ error: 'Server error' });
  }
};

const reactivateUser = async (req, res) => {
  try {
    const user = await adminModel.updateUser(Number(req.params.id), { is_active: true });
    if (!user) return res.status(404).json({ error: 'User not found' });
    res.json({ message: 'User reactivated', user });
  } catch (err) {
    console.error('reactivateUser:', err);
    res.status(500).json({ error: 'Server error' });
  }
};

// ── Stats (UCRP-16) ───────────────────────────────────────────────────────────

const getStats = async (req, res) => {
  try {
    const stats = await adminModel.getStats();
    res.json({ stats });
  } catch (err) {
    console.error('getStats:', err);
    res.status(500).json({ error: 'Server error' });
  }
};

// ── Advisor assignments ───────────────────────────────────────────────────────

const getAdvisors = async (req, res) => {
  try {
    const advisors = await adminModel.getAdvisors();
    res.json({ advisors });
  } catch (err) {
    console.error('getAdvisors:', err);
    res.status(500).json({ error: 'Server error' });
  }
};

const getUnassignedStudents = async (req, res) => {
  try {
    const students = await adminModel.getUnassignedStudents();
    res.json({ students });
  } catch (err) {
    console.error('getUnassignedStudents:', err);
    res.status(500).json({ error: 'Server error' });
  }
};

const assignStudentToAdvisor = async (req, res) => {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) return res.status(400).json({ errors: errors.array() });

    const advisorId = Number(req.body.advisor_id);
    const studentId = Number(req.body.student_id);
    const [advisor, student] = await Promise.all([
      adminModel.getUserById(advisorId), adminModel.getUserById(studentId),
    ]);
    if (advisor?.role !== 'advisor' || !advisor.is_active)
      return res.status(404).json({ error: 'Advisor not found' });
    if (student?.role !== 'student' || !student.is_active)
      return res.status(404).json({ error: 'Student not found' });

    await adminModel.assignStudentToAdvisor(advisorId, studentId);
    res.json({ message: 'Student assigned to advisor' });
  } catch (err) {
    console.error('assignStudentToAdvisor:', err);
    res.status(500).json({ error: 'Server error' });
  }
};

// ── User department assignment ────────────────────────────────────────────────

const setUserDepartment = async (req, res) => {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) return res.status(400).json({ errors: errors.array() });

    const { department_id } = req.body;
    const user = await adminModel.setUserDepartment(
      Number(req.params.id),
      department_id ? Number(department_id) : null
    );
    if (!user) return res.status(404).json({ error: 'User not found' });
    res.json({ message: 'Department updated', user });
  } catch (err) {
    if (err.code === '23503') return res.status(404).json({ error: 'Department not found' });
    console.error('setUserDepartment:', err);
    res.status(500).json({ error: 'Server error' });
  }
};

// ── School Faculties ──────────────────────────────────────────────────────────

const getSchoolFaculties = async (req, res) => {
  try {
    const faculties = await adminModel.getSchoolFaculties();
    res.json({ faculties });
  } catch (err) {
    console.error('getSchoolFaculties:', err);
    res.status(500).json({ error: 'Server error' });
  }
};

const createSchoolFaculty = async (req, res) => {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) return res.status(400).json({ errors: errors.array() });
    const faculty = await adminModel.createSchoolFaculty(req.body);
    res.status(201).json({ message: 'Faculty created', faculty });
  } catch (err) {
    if (err.code === '23505') return res.status(409).json({ error: 'Name or code already exists' });
    console.error('createSchoolFaculty:', err);
    res.status(500).json({ error: 'Server error' });
  }
};

const updateSchoolFaculty = async (req, res) => {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) return res.status(400).json({ errors: errors.array() });
    const faculty = await adminModel.updateSchoolFaculty(Number(req.params.id), req.body);
    if (!faculty) return res.status(404).json({ error: 'Faculty not found' });
    res.json({ message: 'Faculty updated', faculty });
  } catch (err) {
    if (err.code === '23505') return res.status(409).json({ error: 'Name or code already exists' });
    console.error('updateSchoolFaculty:', err);
    res.status(500).json({ error: 'Server error' });
  }
};

const deleteSchoolFaculty = async (req, res) => {
  try {
    const deleted = await adminModel.deleteSchoolFaculty(Number(req.params.id));
    if (!deleted) return res.status(404).json({ error: 'Faculty not found' });
    res.json({ message: 'Faculty deleted' });
  } catch (err) {
    if (err.code === '23503') return res.status(409).json({ error: 'Cannot delete — departments still reference this faculty' });
    console.error('deleteSchoolFaculty:', err);
    res.status(500).json({ error: 'Server error' });
  }
};

// ── Departments ───────────────────────────────────────────────────────────────

const getDepartments = async (req, res) => {
  try {
    const departments = await adminModel.getAdminDepartments();
    res.json({ departments });
  } catch (err) {
    console.error('getDepartments:', err);
    res.status(500).json({ error: 'Server error' });
  }
};

const createDepartment = async (req, res) => {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) return res.status(400).json({ errors: errors.array() });
    const department = await adminModel.createDepartment(req.body);
    res.status(201).json({ message: 'Department created', department });
  } catch (err) {
    if (err.code === '23505') return res.status(409).json({ error: 'Name or code already exists' });
    if (err.code === '23503') return res.status(404).json({ error: 'Faculty not found' });
    console.error('createDepartment:', err);
    res.status(500).json({ error: 'Server error' });
  }
};

const updateDepartment = async (req, res) => {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) return res.status(400).json({ errors: errors.array() });
    const department = await adminModel.updateDepartment(Number(req.params.id), req.body);
    if (!department) return res.status(404).json({ error: 'Department not found' });
    res.json({ message: 'Department updated', department });
  } catch (err) {
    if (err.code === '23505') return res.status(409).json({ error: 'Name or code already exists' });
    if (err.code === '23503') return res.status(404).json({ error: 'Faculty not found' });
    console.error('updateDepartment:', err);
    res.status(500).json({ error: 'Server error' });
  }
};

const deleteDepartment = async (req, res) => {
  try {
    const deleted = await adminModel.deleteDepartment(Number(req.params.id));
    if (!deleted) return res.status(404).json({ error: 'Department not found' });
    res.json({ message: 'Department deleted' });
  } catch (err) {
    if (err.code === '23503') return res.status(409).json({ error: 'Cannot delete — users or courses still reference this department' });
    console.error('deleteDepartment:', err);
    res.status(500).json({ error: 'Server error' });
  }
};

module.exports = {
  getUsers, getUser, createUser, updateUser, deactivateUser, reactivateUser,
  setUserDepartment,
  getStats, getAdvisors, getUnassignedStudents, assignStudentToAdvisor,
  getSchoolFaculties, createSchoolFaculty, updateSchoolFaculty, deleteSchoolFaculty,
  getDepartments, createDepartment, updateDepartment, deleteDepartment,
};
