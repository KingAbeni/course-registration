require('dotenv').config();

// ─── Console logger (development) ───────────────────────────────────────────

const logEmail = ({ to, subject, body }) => {
  const w = 64;
  const line  = '─'.repeat(w);
  const dline = '═'.repeat(w);
  const pad   = (str) => `  ${str}`;

  console.log('\n' + dline);
  console.log(pad('📧  EMAIL SENT (development — not delivered)'));
  console.log(dline);
  console.log(pad(`To      : ${to}`));
  console.log(pad(`Subject : ${subject}`));
  console.log(line);
  body.split('\n').forEach((l) => console.log(pad(l)));
  console.log(dline + '\n');
};

// ─── Email templates ─────────────────────────────────────────────────────────

const templates = {

  passwordReset: (name, resetUrl) => ({
    subject: 'Reset your UCRP password',
    body: `Hello ${name},

We received a request to reset your University Course Registration
Portal password.

Click the link below to set a new password:

  ${resetUrl}

This link expires in 1 hour and can only be used once.

If you did not request a password reset, you can ignore this email.
Your password will remain unchanged.

──────────────────────────────────────────────────
University Course Registration Portal
No-reply: noreply@ucrp.edu`,
  }),

  registrationConfirmation: (name, courseName, offeringDetails) => ({
    subject: `Registration confirmed — ${courseName}`,
    body: `Hello ${name},

Your course registration has been confirmed.

  Course  : ${courseName}
  Section : ${offeringDetails.semester} ${offeringDetails.academic_year}
  Faculty : ${offeringDetails.faculty}
  Schedule: ${offeringDetails.schedule}
  Room    : ${offeringDetails.room || 'TBA'}

You can view your full timetable on the student portal.

──────────────────────────────────────────────────
University Course Registration Portal
No-reply: noreply@ucrp.edu`,
  }),

  registrationApproved: (name, courseName) => ({
    subject: `Enrollment approved — ${courseName}`,
    body: `Hello ${name},

Great news! Your advisor has approved your enrollment request.

  Course : ${courseName}
  Status : ✅ Approved

Your timetable has been updated. Log in to the portal to view it.

──────────────────────────────────────────────────
University Course Registration Portal
No-reply: noreply@ucrp.edu`,
  }),

  registrationRejected: (name, courseName, reason) => ({
    subject: `Enrollment not approved — ${courseName}`,
    body: `Hello ${name},

Your advisor has reviewed your enrollment request.

  Course : ${courseName}
  Status : ❌ Not approved
  Reason : ${reason || 'Please contact your advisor for details.'}

If you have questions, please reach out to your assigned advisor
through the portal.

──────────────────────────────────────────────────
University Course Registration Portal
No-reply: noreply@ucrp.edu`,
  }),

  scheduleUpdate: (name, courseName, changes) => ({
    subject: `Schedule update — ${courseName}`,
    body: `Hello ${name},

A schedule change has been made to one of your registered courses.

  Course : ${courseName}

Changes:
${changes}

Please review your updated timetable on the student portal and
check for any conflicts.

──────────────────────────────────────────────────
University Course Registration Portal
No-reply: noreply@ucrp.edu`,
  }),

  advisorPendingApproval: (advisorName, studentName, courseName) => ({
    subject: `Enrollment request pending — ${studentName}`,
    body: `Hello ${advisorName},

A student assigned to you has submitted a course enrollment request
that requires your approval.

  Student : ${studentName}
  Course  : ${courseName}

Log in to the advisor portal to approve or reject this request.

──────────────────────────────────────────────────
University Course Registration Portal
No-reply: noreply@ucrp.edu`,
  }),

};

// ─── Send function ────────────────────────────────────────────────────────────

const sendEmail = async ({ to, subject, body }) => {
  if (process.env.NODE_ENV !== 'production') {
    logEmail({ to, subject, body });
    return;
  }
  // TODO Epic 7 (UCRP-19): plug in nodemailer / SendGrid here
  // const transporter = nodemailer.createTransport({ ... });
  // await transporter.sendMail({ from: process.env.EMAIL_FROM, to, subject, html: ... });
};

// ─── Convenience senders ─────────────────────────────────────────────────────

const sendPasswordReset = (to, name, token) => {
  const resetUrl = `${process.env.FRONTEND_URL}/reset-password?token=${token}`;
  const { subject, body } = templates.passwordReset(name, resetUrl);
  return sendEmail({ to, subject, body });
};

const sendRegistrationConfirmation = (to, name, courseName, offeringDetails) => {
  const { subject, body } = templates.registrationConfirmation(name, courseName, offeringDetails);
  return sendEmail({ to, subject, body });
};

const sendRegistrationApproved = (to, name, courseName) => {
  const { subject, body } = templates.registrationApproved(name, courseName);
  return sendEmail({ to, subject, body });
};

const sendRegistrationRejected = (to, name, courseName, reason) => {
  const { subject, body } = templates.registrationRejected(name, courseName, reason);
  return sendEmail({ to, subject, body });
};

const sendScheduleUpdate = (to, name, courseName, changes) => {
  const { subject, body } = templates.scheduleUpdate(name, courseName, changes);
  return sendEmail({ to, subject, body });
};

const sendAdvisorPendingApproval = (to, advisorName, studentName, courseName) => {
  const { subject, body } = templates.advisorPendingApproval(advisorName, studentName, courseName);
  return sendEmail({ to, subject, body });
};

module.exports = {
  sendPasswordReset,
  sendRegistrationConfirmation,
  sendRegistrationApproved,
  sendRegistrationRejected,
  sendScheduleUpdate,
  sendAdvisorPendingApproval,
};
