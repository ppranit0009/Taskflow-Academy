const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const { rateLimit } = require('express-rate-limit');
const mongoose = require('mongoose');
require('dotenv').config();

const connectDB = require('./config/database');
const { captureError } = require('./services/errorTracker');
const { getFeatureFlags } = require('./services/featureFlags');

const authRoutes = require('./routes/auth');
const userRoutes = require('./routes/users');
const classRoutes = require('./routes/classes');
const assignmentRoutes = require('./routes/assignments');
const attendanceRoutes = require('./routes/attendance');
const scheduleRoutes = require('./routes/schedules');
const noticeRoutes = require('./routes/notices');
const leaveRoutes = require('./routes/leave');
const errorRoutes = require('./routes/errors');
const featureFlagRoutes = require('./routes/featureFlags');

const app = express();
const PORT = process.env.PORT || 5000;
const APP_ENV = process.env.APP_ENV || process.env.NODE_ENV || 'development';
const MAX_HEAP_MB = parseInt(process.env.MAX_HEAP_MB || '480', 10);

// Rate limiting
const limiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 200,
});

// Allowed frontend origins (supports comma-separated list for staging + production)
const allowedOrigins = (process.env.FRONTEND_URL || 'http://localhost:5173,http://localhost:4173,http://localhost:3000')
  .split(',')
  .map((o) => o.trim())
  .filter(Boolean);

// Middleware
app.use(helmet());
app.use(limiter);
app.use(cors({
  origin: (origin, callback) => {
    if (!origin || allowedOrigins.includes(origin)) {
      return callback(null, true);
    }
    return callback(new Error(`CORS blocked for origin: ${origin}`));
  },
  credentials: true,
}));
app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true }));

// Routes
app.use('/api/auth', authRoutes);
app.use('/api/users', userRoutes);
app.use('/api/classes', classRoutes);
app.use('/api/assignments', assignmentRoutes);
app.use('/api/attendance', attendanceRoutes);
app.use('/api/schedules', scheduleRoutes);
app.use('/api/notices', noticeRoutes);
app.use('/api/leave', leaveRoutes);
app.use('/api/errors', errorRoutes);
app.use('/api/feature-flags', featureFlagRoutes);

// Liveness health check — returns 503 if event loop/memory exceeds safe limit so supervisor restarts
app.get('/api/health', (req, res) => {
  const memory = process.memoryUsage();
  const heapUsedMb = Math.round(memory.heapUsed / 1024 / 1024);
  const dbStates = ['disconnected', 'connected', 'connecting', 'disconnecting'];
  const dbStatus = dbStates[mongoose.connection.readyState] || 'unknown';
  const healthy = heapUsedMb < MAX_HEAP_MB;

  res.status(healthy ? 200 : 503).json({
    status: healthy ? 'OK' : 'DEGRADED',
    environment: APP_ENV,
    uptimeSeconds: Math.round(process.uptime()),
    memory: {
      heapUsedMb,
      rssMb: Math.round(memory.rss / 1024 / 1024),
    },
    database: dbStatus,
    featureFlagsCount: Object.keys(getFeatureFlags()).length,
    timestamp: new Date().toISOString(),
  });
});

// Readiness check — verifies MongoDB connectivity before accepting live traffic
app.get('/api/health/ready', (req, res) => {
  const isDbConnected = mongoose.connection.readyState === 1;
  res.status(isDbConnected ? 200 : 503).json({
    ready: isDbConnected,
    database: isDbConnected ? 'connected' : 'not_connected',
    environment: APP_ENV,
    timestamp: new Date().toISOString(),
  });
});

// Error handling & automatic tracking middleware
app.use(async (err, req, res, next) => {
  console.error(err.stack || err.message);
  await captureError({
    source: 'backend',
    severity: err.status >= 500 || !err.status ? 'critical' : 'error',
    message: err.message || 'Unhandled server error',
    stack: err.stack,
    route: `${req.method} ${req.originalUrl}`,
    environment: APP_ENV,
    userRole: req.user?.role,
    userId: req.user?.id,
  });

  res.status(err.status || 500).json({
    message: 'Something went wrong!',
    error: APP_ENV === 'development' || APP_ENV === 'staging' ? err.message : undefined,
  });
});

// 404 handler
app.use('*', (req, res) => {
  res.status(404).json({ message: 'Route not found' });
});

let server;

if (require.main === module) {
  connectDB();
  server = app.listen(PORT, () => {
    console.log(`Server running on port ${PORT} [${APP_ENV}]`);
  });

  const gracefulShutdown = (signal) => {
    console.log(`${signal} received, shutting down cleanly...`);
    if (server) {
      server.close(async () => {
        await mongoose.connection.close().catch(() => {});
        process.exit(0);
      });
      setTimeout(() => process.exit(1), 8000).unref();
    } else {
      process.exit(0);
    }
  };

  process.on('SIGTERM', () => gracefulShutdown('SIGTERM'));
  process.on('SIGINT', () => gracefulShutdown('SIGINT'));

  process.on('unhandledRejection', async (reason) => {
    await captureError({
      source: 'backend',
      severity: 'critical',
      message: reason instanceof Error ? reason.message : String(reason),
      stack: reason instanceof Error ? reason.stack : undefined,
      route: 'process.unhandledRejection',
      environment: APP_ENV,
    });
  });

  // Exit non-zero on fatal uncaught exceptions so PM2/Render/Docker restarts the server immediately
  process.on('uncaughtException', async (err) => {
    console.error('FATAL uncaughtException:', err);
    await captureError({
      source: 'backend',
      severity: 'critical',
      message: err.message,
      stack: err.stack,
      route: 'process.uncaughtException',
      environment: APP_ENV,
    });
    process.exit(1);
  });
}

module.exports = app;
