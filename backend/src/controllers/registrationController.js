const { validationResult } = require('express-validator');
const courseModel       = require('../models/courseModel');
const registrationModel = require('../models/registrationModel');
const advisorModel      = require('../models/advisorModel');
const userModel         = require('../models/userModel');
const {
  sendRegistrationConfirmation,
  sendAdvisorPendingApproval,
} = require('../services/emailService');
const { inTransaction, Refusal } = require('../config/transaction');

const register = async (req, res) => {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) return res.status(400).json({ errors: errors.array() });

    const studentId  = req.user.id;
    const offeringId = Number(req.body.offering_id);

    // 1. offering exists & is active
    const offering = await courseModel.getOfferingById(offeringId);
    if (!offering || offering.status !== 'active')
      return res.status(404).json({ error: 'Course offering not found or not active' });

    // 2. fast-fail capacity check (not the enforcement — claimSeat below is atomic)
    if (offering.current_enrollment >= offering.max_enrollment)
      return res.status(409).json({ error: 'This offering is full' });

    const registration = await inTransaction(async (client) => {
      // 3. take the seat. claimSeat uses UPDATE ... WHERE current_enrollment < max_enrollment
      //    so concurrent requests cannot both succeed for the last one. It also locks the
      //    offering, and the next line locks the student, so requests that arrive together
      //    are checked one after the other. A refusal below gives the seat back.
      const claimed = await registrationModel.claimSeat(offeringId, client);
      if (!claimed) throw new Refusal(409, { error: 'This offering is full' });
      await userModel.lock(studentId, client);

      // 4. duplicate
      const existing = await registrationModel.findDuplicate(studentId, offeringId, client);
      if (existing)
        throw new Refusal(409, { error: `Already registered — status: ${existing.status}` });

      // 5. prerequisites
      const missing = await registrationModel.getMissingPrerequisites(studentId, offeringId, client);
      if (missing.length > 0)
        throw new Refusal(422, {
          error: 'Missing prerequisites',
          missing: missing.map((p) => `${p.code} — ${p.name}`),
        });

      // 6. schedule conflicts
      const conflicts = await registrationModel.getConflictingSchedules(studentId, offeringId, client);
      if (conflicts.length > 0)
        throw new Refusal(422, {
          error: 'Schedule conflict',
          conflicts: conflicts.map((c) => `${c.course_code} on ${c.day_of_week}`),
        });

      return registrationModel.create(studentId, offeringId, client);
    });

    // 7. email notifications (non-blocking)
    emailAboutRequest(req.user, offering).catch(console.error);

    res.status(201).json({ message: 'Registration submitted — pending advisor approval', registration });
  } catch (err) {
    if (err instanceof Refusal) return res.status(err.status).json(err.body);
    console.error('register error:', err);
    res.status(500).json({ error: 'Server error' });
  }
};

// helper — tells the student their request arrived, and their advisor that it is waiting
const emailAboutRequest = async (student, offering) => {
  const schedules = await courseModel.getOfferingSchedules(offering.id);
  const scheduleStr = schedules.length
    ? schedules.map((s) => `${s.day_of_week} ${s.start_time}–${s.end_time}`).join(', ')
    : 'TBA';

  sendRegistrationConfirmation(student.email, student.name, offering.course_name, {
    semester: offering.semester,
    academic_year: offering.academic_year,
    faculty: offering.faculty_name || 'TBA',
    schedule: scheduleStr,
    room: schedules[0]?.room || null,
  }).catch(console.error);

  for (const advisor of await advisorModel.getAdvisorsOf(student.id))
    sendAdvisorPendingApproval(advisor.email, advisor.name, student.name, offering.course_name)
      .catch(console.error);
};

const getMyRegistrations = async (req, res) => {
  try {
    const registrations = await registrationModel.getMyRegistrations(req.user.id);
    res.json({ registrations });
  } catch (err) {
    console.error('getMyRegistrations error:', err);
    res.status(500).json({ error: 'Server error' });
  }
};

const getTimetable = async (req, res) => {
  try {
    const timetable = await registrationModel.getTimetable(req.user.id);
    res.json({ timetable });
  } catch (err) {
    console.error('getTimetable error:', err);
    res.status(500).json({ error: 'Server error' });
  }
};

const drop = async (req, res) => {
  try {
    const registrationId = Number(req.params.id);
    const registration = await registrationModel.drop(registrationId, req.user.id);
    if (!registration) {
      if (await registrationModel.isCompleted(registrationId, req.user.id))
        return res.status(409).json({ error: 'This class is completed, so it can no longer be dropped' });
      return res.status(404).json({ error: 'Registration not found or already dropped' });
    }

    await registrationModel.decrementEnrollment(registration.offering_id);

    res.json({ message: 'Course dropped successfully', registration });
  } catch (err) {
    console.error('drop error:', err);
    res.status(500).json({ error: 'Server error' });
  }
};

module.exports = { register, getMyRegistrations, getTimetable, drop };
