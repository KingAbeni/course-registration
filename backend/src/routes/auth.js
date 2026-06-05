const { Router } = require('express');
const { body } = require('express-validator');
const { login, register, forgotPassword, resetPassword, getMe } = require('../controllers/authController');
const { authenticate } = require('../middleware/auth');

const router = Router();

router.post('/login', [
  body('email').isEmail().withMessage('Valid email required').normalizeEmail(),
  body('password').notEmpty().withMessage('Password required'),
], login);

router.post('/register', [
  body('name').trim().notEmpty().withMessage('Name required'),
  body('email').isEmail().withMessage('Valid email required').normalizeEmail(),
  body('password').isLength({ min: 6 }).withMessage('Password must be at least 6 characters'),
  body('role').optional().isIn(['student', 'faculty', 'advisor', 'admin']).withMessage('Invalid role'),
  body('department_id').optional().isInt({ min: 1 }).withMessage('Invalid department'),
], register);

router.post('/forgot-password', [
  body('email').isEmail().withMessage('Valid email required').normalizeEmail(),
], forgotPassword);

router.post('/reset-password', [
  body('token').notEmpty().withMessage('Token required'),
  body('password').isLength({ min: 6 }).withMessage('Password must be at least 6 characters'),
], resetPassword);

router.get('/me', authenticate, getMe);

module.exports = router;
