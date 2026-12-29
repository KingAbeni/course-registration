const { rateLimit, ipKeyGenerator } = require('express-rate-limit');

// The counts are kept in memory, so they start again when the server restarts and
// each server process has its own.
const limiter = (options) =>
  rateLimit({ windowMs: 15 * 60 * 1000, standardHeaders: true, legacyHeaders: false, ...options });

const byAddress         = (req) => ipKeyGenerator(req.ip);
const byEmailAndAddress = (req) => `${req.body.email} ${byAddress(req)}`;

// Only failed sign-ins count. The first limit stops guessing at one account, the
// second stops trying one password on many. The second is high because everyone on
// a campus network can share one address.
const loginLimits = [
  limiter({
    limit: 10,
    skipSuccessfulRequests: true,
    keyGenerator: byEmailAndAddress,
    message: { error: 'Too many failed sign-ins for this account. Try again in 15 minutes.' },
  }),
  limiter({
    limit: 300,
    skipSuccessfulRequests: true,
    keyGenerator: byAddress,
    message: { error: 'Too many failed sign-ins from this network. Try again in 15 minutes.' },
  }),
];

// Each request sends a real email, so nobody's inbox can be flooded with them
const resetLinkLimit = limiter({
  limit: 5,
  keyGenerator: byEmailAndAddress,
  message: { error: 'Too many reset links requested. Try again in 15 minutes.' },
});

module.exports = { loginLimits, resetLinkLimit };
