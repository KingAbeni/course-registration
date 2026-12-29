const { validationResult } = require('express-validator');
const advisorModel = require('../models/advisorModel');
const registrationModel = require('../models/registrationModel');
const {
  sendRegistrationApproved,
  sendRegistrationRejected,
} = require('../services/emailService');
const pool = require('../config/db');

// ── Students ──────────────────────────────────────────────────────────────────

const getAssignedStudents = async (req, res) => {
  try {
    const students = await advisorModel.getAssignedStudents(
      req.user.id, req.query.search || null
    );
    res.json({ students });
  } catch (err) {
    console.error('getAssignedStudents:', err);
    res.status(500).json({ error: 'Server error' });
  }
};

const getStudentHistory = async (req, res) => {
  try {
    const history = await advisorModel.getStudentHistory(
      Number(req.params.studentId), req.user.id
    );
    if (history === null)
      return res.status(403).json({ error: 'Student not assigned to you' });
    res.json({ history });
  } catch (err) {
    console.error('getStudentHistory:', err);
    res.status(500).json({ error: 'Server error' });
  }
};

const assignStudent = async (req, res) => {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) return res.status(400).json({ errors: errors.array() });

    const studentId = Number(req.body.student_id);
    const { rows } = await pool.query(
      `SELECT id, name, email, role FROM users WHERE id = $1 AND role = 'student' AND is_active = TRUE`,
      [studentId]
    );
    if (!rows[0]) return res.status(404).json({ error: 'Student not found' });

    await advisorModel.assignStudent(req.user.id, studentId);
    res.json({ message: `${rows[0].name} assigned to you`, student: rows[0] });
  } catch (err) {
    console.error('assignStudent:', err);
    res.status(500).json({ error: 'Server error' });
  }
};

const unassignStudent = async (req, res) => {
  try {
    const removed = await advisorModel.unassignStudent(
      req.user.id, Number(req.params.studentId)
    );
    if (!removed) return res.status(404).json({ error: 'Assignment not found' });
    res.json({ message: 'Student unassigned' });
  } catch (err) {
    console.error('unassignStudent:', err);
    res.status(500).json({ error: 'Server error' });
  }
};

// ── Approvals ─────────────────────────────────────────────────────────────────

const getPendingApprovals = async (req, res) => {
  try {
    const approvals = await advisorModel.getPendingApprovals(req.user.id);
    res.json({ approvals });
  } catch (err) {
    console.error('getPendingApprovals:', err);
    res.status(500).json({ error: 'Server error' });
  }
};

const getAllApprovals = async (req, res) => {
  try {
    const approvals = await advisorModel.getAllApprovals(req.user.id);
    res.json({ approvals });
  } catch (err) {
    console.error('getAllApprovals:', err);
    res.status(500).json({ error: 'Server error' });
  }
};

const approve = async (req, res) => {
  try {
    const registrationId = Number(req.params.id);
    const registration = await advisorModel.setRegistrationStatus(
      registrationId, req.user.id, 'approved'
    );
    if (!registration) {
      const pending = (await advisorModel.getPendingApprovals(req.user.id))
        .find((p) => p.id === registrationId && p.offering_status !== 'active');
      if (pending)
        return res.status(409).json({ error: `This class is ${pending.offering_status}, so the request can only be rejected` });
      return res.status(404).json({ error: 'Registration not found, not pending, or student not assigned to you' });
    }

    const { rows } = await pool.query(
      `SELECT c.name AS course_name FROM registrations r
       JOIN course_offerings co ON co.id = r.offering_id
       JOIN courses c ON c.id = co.course_id
       WHERE r.id = $1`, [registration.id]
    );
    const courseName = rows[0]?.course_name || 'Unknown course';

    sendRegistrationApproved(registration.student_email, registration.student_name, courseName)
      .catch(console.error);

    res.json({ message: 'Registration approved', registration });
  } catch (err) {
    console.error('approve:', err);
    res.status(500).json({ error: 'Server error' });
  }
};

const reject = async (req, res) => {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) return res.status(400).json({ errors: errors.array() });

    const reason = req.body.reason || null;
    const registration = await advisorModel.setRegistrationStatus(
      Number(req.params.id), req.user.id, 'rejected', reason
    );
    if (!registration)
      return res.status(404).json({ error: 'Registration not found, not pending, or student not assigned to you' });

    // give the seat back, same as when a student drops
    await registrationModel.decrementEnrollment(registration.offering_id);

    const { rows } = await pool.query(
      `SELECT c.name AS course_name FROM registrations r
       JOIN course_offerings co ON co.id = r.offering_id
       JOIN courses c ON c.id = co.course_id
       WHERE r.id = $1`, [registration.id]
    );
    const courseName = rows[0]?.course_name || 'Unknown course';

    sendRegistrationRejected(
      registration.student_email, registration.student_name, courseName, reason
    ).catch(console.error);

    res.json({ message: 'Registration rejected', registration });
  } catch (err) {
    console.error('reject:', err);
    res.status(500).json({ error: 'Server error' });
  }
};

module.exports = {
  getAssignedStudents, getStudentHistory, assignStudent, unassignStudent,
  getPendingApprovals, getAllApprovals, approve, reject,
};
