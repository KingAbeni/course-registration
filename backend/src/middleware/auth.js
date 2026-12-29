const jwt = require('jsonwebtoken');
const userModel = require('../models/userModel');

const authenticate = async (req, res, next) => {
  const header = req.headers.authorization;
  if (!header?.startsWith('Bearer ')) {
    return res.status(401).json({ error: 'No token provided' });
  }
  const token = header.split(' ')[1];

  let payload;
  try {
    payload = jwt.verify(token, process.env.JWT_SECRET);
  } catch {
    return res.status(401).json({ error: 'Invalid or expired token' });
  }

  try {
    // The token only says who signed in. Role, department and status come from the
    // database, so deactivating or demoting someone takes effect straight away, and
    // so does resetting a password (tokens from before that feature count as version 0).
    const user = await userModel.findSignedIn(payload.id, payload.v ?? 0);
    if (!user) {
      return res.status(401).json({ error: 'Your session has ended. Please sign in again.' });
    }
    req.user = user;
    next();
  } catch (err) {
    next(err);
  }
};

// authorize('admin', 'faculty') — pass allowed roles
const authorize = (...roles) => (req, res, next) => {
  if (!roles.includes(req.user.role)) {
    return res.status(403).json({ error: 'Access denied' });
  }
  next();
};

module.exports = { authenticate, authorize };
