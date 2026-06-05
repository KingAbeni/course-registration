const { validationResult } = require('express-validator');
const facultyModel = require('../models/facultyModel');
const { sendScheduleUpdate } = require('../services/emailService');
const pool = require('../config/db');

// ── Courses ──────────────────────────────────────────────────────────────────

const createCourse = async (req, res) => {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) return res.status(400).json({ errors: errors.array() });

    const { code, name, description, credits, department_id } = req.body;
    const course = await facultyModel.createCourse({
      code: code.toUpperCase(),
      name, description, credits,
      departmentId: department_id || null,
      createdBy: req.user.id,
    });
    res.status(201).json({ message: 'Course created', course });
  } catch (err) {
    if (err.code === '23505') return res.status(409).json({ error: 'Course code already exists' });
    console.error('createCourse:', err);
    res.status(500).json({ error: 'Server error' });
  }
};

const getMyCourses = async (req, res) => {
  try {
    const courses = await facultyModel.getMyCourses(req.user.id);
    res.json({ courses });
  } catch (err) {
    console.error('getMyCourses:', err);
    res.status(500).json({ error: 'Server error' });
  }
};

const getCourse = async (req, res) => {
  try {
    const course = await facultyModel.getCourseByIdForFaculty(
      Number(req.params.id), req.user.id
    );
    if (!course) return res.status(404).json({ error: 'Course not found' });
    res.json({ course });
  } catch (err) {
    console.error('getCourse:', err);
    res.status(500).json({ error: 'Server error' });
  }
};

const updateCourse = async (req, res) => {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) return res.status(400).json({ errors: errors.array() });

    const course = await facultyModel.updateCourse(
      Number(req.params.id), req.user.id, req.body
    );
    if (!course) return res.status(404).json({ error: 'Course not found' });
    res.json({ message: 'Course updated', course });
  } catch (err) {
    console.error('updateCourse:', err);
    res.status(500).json({ error: 'Server error' });
  }
};

const getAllCourses = async (req, res) => {
  try {
    const courses = await facultyModel.getAllCourses();
    res.json({ courses });
  } catch (err) {
    console.error('getAllCourses:', err);
    res.status(500).json({ error: 'Server error' });
  }
};

const getDepartmentCourses = async (req, res) => {
  try {
    const departmentId = req.user.department_id;
    const courses = await facultyModel.getDepartmentCourses(departmentId);
    res.json({ courses });
  } catch (err) {
    console.error('getDepartmentCourses:', err);
    res.status(500).json({ error: 'Server error' });
  }
};

// ── Prerequisites ─────────────────────────────────────────────────────────────

const addPrerequisite = async (req, res) => {
  try {
    const courseId = Number(req.params.id);
    const prereqId = Number(req.body.prerequisite_id);

    if (courseId === prereqId)
      return res.status(400).json({ error: 'A course cannot be its own prerequisite' });

    // verify ownership
    const course = await facultyModel.getCourseByIdForFaculty(courseId, req.user.id);
    if (!course) return res.status(404).json({ error: 'Course not found' });

    await facultyModel.addPrerequisite(courseId, prereqId);
    res.json({ message: 'Prerequisite added' });
  } catch (err) {
    if (err.code === '23503') return res.status(404).json({ error: 'Prerequisite course not found' });
    console.error('addPrerequisite:', err);
    res.status(500).json({ error: 'Server error' });
  }
};

const removePrerequisite = async (req, res) => {
  try {
    const course = await facultyModel.getCourseByIdForFaculty(
      Number(req.params.id), req.user.id
    );
    if (!course) return res.status(404).json({ error: 'Course not found' });

    const removed = await facultyModel.removePrerequisite(
      Number(req.params.id), Number(req.params.prereqId)
    );
    if (!removed) return res.status(404).json({ error: 'Prerequisite not found' });
    res.json({ message: 'Prerequisite removed' });
  } catch (err) {
    console.error('removePrerequisite:', err);
    res.status(500).json({ error: 'Server error' });
  }
};

// ── Offerings ─────────────────────────────────────────────────────────────────

const createOffering = async (req, res) => {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) return res.status(400).json({ errors: errors.array() });

    const { course_id, semester, academic_year, max_enrollment } = req.body;

    // verify faculty owns the course
    const course = await facultyModel.getCourseByIdForFaculty(
      Number(course_id), req.user.id
    );
    if (!course) return res.status(404).json({ error: 'Course not found' });

    const offering = await facultyModel.createOffering({
      courseId: course_id,
      facultyId: req.user.id,
      semester, academicYear: academic_year,
      maxEnrollment: max_enrollment,
    });
    res.status(201).json({ message: 'Offering created', offering });
  } catch (err) {
    console.error('createOffering:', err);
    res.status(500).json({ error: 'Server error' });
  }
};

const getMyOfferings = async (req, res) => {
  try {
    const offerings = await facultyModel.getMyOfferings(req.user.id);
    res.json({ offerings });
  } catch (err) {
    console.error('getMyOfferings:', err);
    res.status(500).json({ error: 'Server error' });
  }
};

const updateOffering = async (req, res) => {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) return res.status(400).json({ errors: errors.array() });

    const offering = await facultyModel.updateOffering(
      Number(req.params.id), req.user.id, req.body
    );
    if (!offering) return res.status(404).json({ error: 'Offering not found' });
    res.json({ message: 'Offering updated', offering });
  } catch (err) {
    console.error('updateOffering:', err);
    res.status(500).json({ error: 'Server error' });
  }
};

// ── Schedules (UCRP-17, 18) ───────────────────────────────────────────────────

const addSchedule = async (req, res) => {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) return res.status(400).json({ errors: errors.array() });

    const offeringId = Number(req.params.id);
    const { day_of_week, start_time, end_time, room } = req.body;

    // verify faculty owns the offering
    const offering = await facultyModel.getOfferingForFaculty(offeringId, req.user.id);
    if (!offering) return res.status(404).json({ error: 'Offering not found' });

    // UCRP-18: room conflict check
    if (room) {
      const conflicts = await facultyModel.checkRoomConflict(
        day_of_week, start_time, end_time, room
      );
      if (conflicts.length > 0) {
        return res.status(409).json({
          error: 'Room conflict detected',
          conflicts: conflicts.map((c) =>
            `${c.code} uses ${c.room} on ${c.day_of_week} ${c.start_time}–${c.end_time}`
          ),
        });
      }
    }

    const schedule = await facultyModel.addSchedule({
      offeringId, dayOfWeek: day_of_week,
      startTime: start_time, endTime: end_time, room,
    });

    // Notify enrolled students of new schedule slot (UCRP-20)
    notifyEnrolledStudents(offeringId, offering, schedule).catch(console.error);

    res.status(201).json({ message: 'Schedule added', schedule });
  } catch (err) {
    console.error('addSchedule:', err);
    res.status(500).json({ error: 'Server error' });
  }
};

const deleteSchedule = async (req, res) => {
  try {
    const schedule = await facultyModel.deleteSchedule(
      Number(req.params.scheduleId), req.user.id
    );
    if (!schedule) return res.status(404).json({ error: 'Schedule not found' });
    res.json({ message: 'Schedule removed', schedule });
  } catch (err) {
    console.error('deleteSchedule:', err);
    res.status(500).json({ error: 'Server error' });
  }
};

// helper — email enrolled students when schedule changes
const notifyEnrolledStudents = async (offeringId, offering, newSlot) => {
  const { rows } = await pool.query(
    `SELECT u.email, u.name FROM registrations r
     JOIN users u ON u.id = r.student_id
     WHERE r.offering_id = $1 AND r.status IN ('pending','approved')`,
    [offeringId]
  );
  const change = `Added: ${newSlot.day_of_week} ${newSlot.start_time}–${newSlot.end_time}${newSlot.room ? ' · ' + newSlot.room : ''}`;
  for (const s of rows) {
    await sendScheduleUpdate(
      s.email, s.name,
      `${offering.course_code} — ${offering.course_name}`,
      change
    );
  }
};

module.exports = {
  createCourse, getMyCourses, getCourse, updateCourse, getAllCourses, getDepartmentCourses,
  addPrerequisite, removePrerequisite,
  createOffering, getMyOfferings, updateOffering,
  addSchedule, deleteSchedule,
};
