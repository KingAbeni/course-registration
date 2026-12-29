const { Router } = require('express');
const { body } = require('express-validator');
const { login, register, forgotPassword, resetPassword, getMe } = require('../controllers/authController');
const { authenticate } = require('../middleware/auth');
const { loginLimits, resetLinkLimit } = require('../middleware/rateLimits');
const { text, email, newPassword, id } = require('../middleware/validators');

const router = Router();

router.post('/login', [
  email(),
  body('password', 'Password required').isString().bail().notEmpty(),
], loginLimits, login);

router.post('/register', [
  text('name', 'Name', 120),
  email(),
  newPassword(),
  // Anyone can call this, so it only creates students. Staff accounts are created
  // by an admin (POST /api/admin/users) or with `npm run create-admin`.
  body('role').optional().equals('student').withMessage('Only student accounts can be created here'),
  id('department_id', 'Invalid department').optional(),
], register);

router.post('/forgot-password', [
  email(),
], resetLinkLimit, forgotPassword);

router.post('/reset-password', [
  body('token').notEmpty().withMessage('Token required'),
  newPassword(),
], resetPassword);

router.get('/me', authenticate, getMe);

module.exports = router;
