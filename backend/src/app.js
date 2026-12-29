require('dotenv').config();
const express = require('express');
const cors = require('cors');
const morgan = require('morgan');
const { singleValuesOnly } = require('./middleware/validators');

const app = express();

// Behind a reverse proxy every request seems to come from the proxy. This makes
// Express read the visitor's own address, which the rate limits need.
const proxies = Number(process.env.TRUST_PROXY);
if (proxies > 0) app.set('trust proxy', proxies);

app.use(morgan(':method :url :status :res[content-length] bytes — :response-time ms'));

app.use(cors({
  origin: process.env.FRONTEND_URL || 'http://localhost:3000',
  credentials: true,
}));

app.use(express.json());
app.use(express.urlencoded({ extended: true }));
app.use(singleValuesOnly);

app.get('/api/health', (req, res) => {
  res.json({ status: 'OK', message: 'UCRP API is running', env: process.env.NODE_ENV });
});

// Public lookup endpoints (no auth — used by registration form)
app.use('/api/public', require('./routes/public'));

// Epic 2 — Authentication (UCRP-3, UCRP-4, UCRP-5)
app.use('/api/auth', require('./routes/auth'));

// Epic 3 — Student Module (UCRP-6, UCRP-7, UCRP-8, UCRP-9)
app.use('/api/courses',       require('./routes/courses'));
app.use('/api/registrations', require('./routes/registrations'));

// Epic 4 — Faculty Module (UCRP-10, 11, 12, 17, 18)
app.use('/api/faculty', require('./routes/faculty'));

// Epic 5 — Advisor Module (UCRP-13, 14)
app.use('/api/advisor', require('./routes/advisor'));

// Epic 6 — Admin Module (UCRP-15, 16)
app.use('/api/admin', require('./routes/admin'));

app.use((req, res) => {
  res.status(404).json({ error: 'Route not found' });
});

app.use((err, req, res, next) => {
  // Express marks requests it can't read, such as broken JSON, with a 4xx status
  if (err.status >= 400 && err.status < 500)
    return res.status(err.status).json({ error: 'The request could not be read' });
  console.error(err.stack);
  res.status(500).json({ error: 'Internal server error' });
});

module.exports = app;
