const { validationResult } = require('express-validator');
const courseModel       = require('../models/courseModel');
const registrationModel = require('../models/registrationModel');
const {
  sendRegistrationConfirmation,
  sendAdvisorPendingApproval,
} = require('../services/emailService');
const pool = require('../config/db');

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

    // 3. duplicate
    const existing = await registrationModel.findDuplicate(studentId, offeringId);
    if (existing)
      return res.status(409).json({ error: `Already registered — status: ${existing.status}` });

    // 4. prerequisites
    const missing = await registrationModel.getMissingPrerequisites(offering.course_id, studentId);
    if (missing.length > 0)
      return res.status(422).json({
        error: 'Missing prerequisites',
        missing: missing.map((p) => `${p.code} — ${p.name}`),
      });

    // 5. schedule conflicts
    const conflicts = await registrationModel.getConflictingSchedules(studentId, offeringId);
    if (conflicts.length > 0)
      return res.status(422).json({
        error: 'Schedule conflict',
        conflicts: conflicts.map((c) => `${c.course_code} on ${c.day_of_week}`),
      });

    // 6. atomically claim seat + create registration in one transaction
    //    claimSeat uses UPDATE ... WHERE current_enrollment < max_enrollment
    //    so concurrent requests cannot both succeed for the last seat
    const client = await pool.connect();
    let registration;
    try {
      await client.query('BEGIN');
      const claimed = await registrationModel.claimSeat(offeringId, client);
      if (!claimed) {
        await client.query('ROLLBACK');
        return res.status(409).json({ error: 'This offering is full' });
      }
      registration = await registrationModel.create(studentId, offeringId, client);
      await client.query('COMMIT');
    } catch (e) {
      await client.query('ROLLBACK');
      throw e;
    } finally {
      client.release();
    }

    // 7. email notifications (non-blocking)
    const schedules = await courseModel.getOfferingSchedules(offeringId);
    const scheduleStr = schedules.length
      ? schedules.map((s) => `${s.day_of_week} ${s.start_time}–${s.end_time}`).join(', ')
      : 'TBA';

    sendRegistrationConfirmation(req.user.email, req.user.name, offering.course_name, {
      semester: offering.semester,
      academic_year: offering.academic_year,
      faculty: offering.faculty_name || 'TBA',
      schedule: scheduleStr,
      room: schedules[0]?.room || null,
    }).catch(console.error);

    res.status(201).json({ message: 'Registration submitted — pending advisor approval', registration });
  } catch (err) {
    console.error('register error:', err);
    res.status(500).json({ error: 'Server error' });
  }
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
    const registration = await registrationModel.drop(
      Number(req.params.id),
      req.user.id
    );
    if (!registration)
      return res.status(404).json({ error: 'Registration not found or already dropped' });

    await registrationModel.decrementEnrollment(registration.offering_id);

    res.json({ message: 'Course dropped successfully', registration });
  } catch (err) {
    console.error('drop error:', err);
    res.status(500).json({ error: 'Server error' });
  }
};

module.exports = { register, getMyRegistrations, getTimetable, drop };
