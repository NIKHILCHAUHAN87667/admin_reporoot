// backend/src/app.js
require('dotenv').config();

const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const morgan = require('morgan');
const rateLimit = require('express-rate-limit');

const authRoutes = require('./routes/auth.routes');
const namasteRoutes = require('./routes/namaste.routes');
const icdRoutes = require('./routes/icd.routes');
const conceptmapRoutes = require('./routes/conceptmap.routes');
const reportRoutes = require('./routes/report.routes');

// Init app
const app = express();

// Security middleware
app.use(helmet());
app.use(cors({
  origin: process.env.FRONTEND_URL || 'http://localhost:3000',
  credentials: true,
}));

// Body parsing (must come BEFORE demoSwitch)
app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true, limit: '10mb' }));

// DEMO SWITCH (must come BEFORE limiter & BEFORE normal routes)
const demoSwitch = require('./middleware/demoSwitch');
app.use('/api', demoSwitch);

// Rate limiting — skip demo routes entirely
// Rate limiting — skip demo routes and the auth login route
const limiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 100,
});

app.use('/api', (req, res, next) => {
  // skip demo endpoints
  if (req.path.startsWith('/demo')) return next();

  // IMPORTANT: allow unauthenticated login attempts to bypass the limiter temporarily
  if (req.path === '/auth/login') return next();

  return limiter(req, res, next);
});

// Logging
app.use(morgan(process.env.NODE_ENV === 'production' ? 'combined' : 'dev'));

// Normal routes
app.use('/api/auth', authRoutes);
app.use('/api/namaste', namasteRoutes);
app.use('/api/icd', icdRoutes);
app.use('/api/conceptmap', conceptmapRoutes);
app.use('/api/report', reportRoutes);
app.use('/api/demo', require('./routes/demo.routes'));

// Health Check
app.get('/health', (req, res) => {
  res.json({
    status: 'ok',
    timestamp: new Date().toISOString(),
  });
});

// 404 handler
app.use((req, res) => {
  res.status(404).json({ error: 'Route not found' });
});

// Error handler
app.use((err, req, res, next) => {
  console.error(err.stack);
  res.status(500).json({
    error: process.env.NODE_ENV === 'production'
      ? 'Internal server error'
      : err.message,
  });
});

module.exports = app;
