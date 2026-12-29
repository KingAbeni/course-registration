const { validationResult } = require('express-validator');
const facultyModel = require('../models/facultyModel');
const courseModel  = require('../models/courseModel');
const { sendScheduleUpdate, sendClassCancelled } = require('../services/emailService');
const { inTransaction, Refusal } = require('../config/transaction');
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
    if (err.code === '23503') return res.status(404).json({ error: 'Department not found' });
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

    const { name, description, credits, department_id } = req.body;
    const course = await facultyModel.updateCourse(
      Number(req.params.id), req.user.id,
      { name, description, credits, departmentId: department_id }
    );
    if (!course) return res.status(404).json({ error: 'Course not found' });
    res.json({ message: 'Course updated', course });
  } catch (err) {
    if (err.code === '23503') return res.status(404).json({ error: 'Department not found' });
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
    const errors = validationResult(req);
    if (!errors.isEmpty()) return res.status(400).json({ errors: errors.array() });

    const courseId = Number(req.params.id);
    const prereqId = Number(req.body.prerequisite_id);

    if (courseId === prereqId)
      return res.status(400).json({ error: 'A course cannot be its own prerequisite' });

    // verify ownership
    const course = await facultyModel.getCourseByIdForFaculty(courseId, req.user.id);
    if (!course) return res.status(404).json({ error: 'Course not found' });

    const added = await facultyModel.addPrerequisite(courseId, prereqId);
    if (!added)
      return res.status(409).json({ error: `That course already requires ${course.code}, so neither could be taken first` });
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

    const offeringId = Number(req.params.id);
    const { max_enrollment, status } = req.body;

    const { before, offering } = await inTransaction(async (client) => {
      if (status === 'active') await facultyModel.lockTimetable(offeringId, client);
      const before = await facultyModel.getOfferingForFaculty(offeringId, req.user.id, client);
      if (!before) throw new Refusal(404, { error: 'Offering not found' });

      // While it was cancelled or completed, other classes could take its times
      if (status === 'active' && before.status !== 'active')
        for (const slot of await courseModel.getOfferingSchedules(offeringId, client))
          await refuseClashes(before, slot, req, client);

      const offering = await facultyModel.updateOffering(
        offeringId, req.user.id, { maxEnrollment: max_enrollment, status }, client
      );
      if (!offering)
        throw new Refusal(409, {
          error: `Capacity cannot be lower than the current enrollment (${before.current_enrollment})`,
        });
      return { before, offering };
    });

    if (status === 'cancelled' && before.status !== 'cancelled')
      emailEnrolled(before, sendClassCancelled).catch(console.error);
    if (status === 'active' && before.status === 'cancelled')
      emailEnrolled(before, (to, name, course) =>
        sendScheduleUpdate(to, name, course, 'This class is no longer cancelled.')
      ).catch(console.error);

    res.json({ message: 'Offering updated', offering });
  } catch (err) {
    if (err instanceof Refusal) return res.status(err.status).json(err.body);
    console.error('updateOffering:', err);
    res.status(500).json({ error: 'Server error' });
  }
};

// ── Schedules (UCRP-17, 18) ───────────────────────────────────────────────────

const roomKey = (room) => (room || '').replace(/\s+/g, '').toLowerCase(); // "q 7" is "Q7"

// helper — refuses a time at which the room, the teacher or the students are taken.
// Clashes for students are allowed once the request says { allow_clashes: true }.
const refuseClashes = async (offering, slot, req, client) => {
  const classes = await facultyModel.getClassesAt(offering.id, slot, client);

  const inRoom = classes.filter((c) => slot.room && roomKey(c.room) === roomKey(slot.room));
  if (inRoom.length > 0)
    throw new Refusal(409, {
      error: 'Room conflict detected',
      conflicts: inRoom.map((c) =>
        `${c.code} uses ${c.room} on ${c.day_of_week} ${c.start_time}–${c.end_time}`
      ),
    });

  // An admin can open classes for several teachers, so this is only for a teacher's own
  const taught = classes.filter((c) => c.faculty_id === offering.faculty_id);
  if (req.user.role === 'faculty' && taught.length > 0)
    throw new Refusal(409, {
      error: 'You already teach another class at that time',
      conflicts: taught.map((c) =>
        `you teach ${c.code} on ${c.day_of_week} ${c.start_time}–${c.end_time}`
      ),
    });

  const otherIds = classes.map((c) => c.offering_id).filter((id) => id !== offering.id);
  const clashing = await facultyModel.countSharedStudents(offering.id, otherIds, client);
  if (clashing > 0 && !req.body.allow_clashes)
    throw new Refusal(409, {
      error: `${clashing} enrolled student${clashing === 1 ? ' has' : 's have'} another class at that time`,
      clashing_students: clashing,
    });
};

const addSchedule = async (req, res) => {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) return res.status(400).json({ errors: errors.array() });

    const offeringId = Number(req.params.id);
    const { day_of_week, start_time, end_time, room } = req.body;

    const { offering, schedule } = await inTransaction(async (client) => {
      await facultyModel.lockTimetable(offeringId, client);

      // verify faculty owns the offering
      const offering = await facultyModel.getOfferingForFaculty(offeringId, req.user.id, client);
      if (!offering) throw new Refusal(404, { error: 'Offering not found' });

      // UCRP-18: conflict check
      await refuseClashes(offering, { day_of_week, start_time, end_time, room }, req, client);

      const schedule = await facultyModel.addSchedule({
        offeringId, dayOfWeek: day_of_week,
        startTime: start_time, endTime: end_time, room,
      }, client);
      return { offering, schedule };
    });

    // Notify enrolled students of new schedule slot (UCRP-20)
    emailSlotChange(offering, 'Added', schedule);

    res.status(201).json({ message: 'Schedule added', schedule });
  } catch (err) {
    if (err instanceof Refusal) return res.status(err.status).json(err.body);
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

    const offering = await facultyModel.getOfferingForFaculty(schedule.offering_id, req.user.id);
    emailSlotChange(offering, 'Removed', schedule);

    res.json({ message: 'Schedule removed', schedule });
  } catch (err) {
    console.error('deleteSchedule:', err);
    res.status(500).json({ error: 'Server error' });
  }
};

// helper — calls send(email, name, course) for each enrolled student, one at a time.
// One address that fails doesn't stop the rest.
const emailEnrolled = async (offering, send) => {
  const { rows } = await pool.query(
    `SELECT u.email, u.name FROM registrations r
     JOIN users u ON u.id = r.student_id
     WHERE r.offering_id = $1 AND r.status IN ('pending','approved') AND u.is_active = TRUE`,
    [offering.id]
  );
  const course = `${offering.course_code} — ${offering.course_name} (${offering.semester} ${offering.academic_year})`;
  for (const s of rows) await send(s.email, s.name, course).catch(console.error);
};

const emailSlotChange = (offering, change, slot) => {
  if (offering.status !== 'active') return;
  const time = `${slot.day_of_week} ${slot.start_time}–${slot.end_time}${slot.room ? ' · ' + slot.room : ''}`;
  emailEnrolled(offering, (to, name, course) =>
    sendScheduleUpdate(to, name, course, `${change}: ${time}`)
  ).catch(console.error);
};

module.exports = {
  createCourse, getMyCourses, getCourse, updateCourse, getAllCourses, getDepartmentCourses,
  addPrerequisite, removePrerequisite,
  createOffering, getMyOfferings, updateOffering,
  addSchedule, deleteSchedule,
};
