const express = require('express');
const { rateLimit } = require('express-rate-limit');
const { protect, authorize } = require('../middleware/auth');
const {
  captureError,
  listTrackedErrors,
  resolveTrackedError,
  clearResolvedErrors,
} = require('../services/errorTracker');

const router = express.Router();

const reportLimiter = rateLimit({
  windowMs: 5 * 60 * 1000,
  max: 60,
  message: { success: false, message: 'Too many error reports from this client' },
});

// @desc    Accept client runtime error reports so admins see issues proactively
// @route   POST /api/errors/report
// @access  Public (rate-limited)
router.post('/report', reportLimiter, async (req, res) => {
  try {
    const { message, stack, route, component, severity, environment, userRole, userId } = req.body || {};
    if (!message) {
      return res.status(400).json({ success: false, message: 'Error message is required' });
    }

    const recorded = await captureError({
      source: 'frontend',
      severity: severity || 'error',
      message,
      stack,
      route,
      component,
      environment,
      userRole,
      userId,
    });

    return res.status(201).json({ success: true, data: { id: recorded?.id } });
  } catch (err) {
    return res.status(500).json({ success: false, message: 'Failed to record error report' });
  }
});

// @desc    List tracked frontend & backend errors (Admin only)
// @route   GET /api/errors
router.get('/', protect, authorize('admin'), async (req, res) => {
  try {
    const { status, severity, source } = req.query;
    const errors = await listTrackedErrors({ status, severity, source });
    return res.status(200).json({ success: true, count: errors.length, data: errors });
  } catch (err) {
    return res.status(500).json({ success: false, message: err.message });
  }
});

// @desc    Mark an error as resolved (Admin only)
// @route   PATCH /api/errors/:id/resolve
router.patch('/:id/resolve', protect, authorize('admin'), async (req, res) => {
  try {
    const resolved = await resolveTrackedError(req.params.id);
    if (!resolved) {
      return res.status(404).json({ success: false, message: 'Error record not found' });
    }
    return res.status(200).json({ success: true, data: resolved });
  } catch (err) {
    return res.status(500).json({ success: false, message: err.message });
  }
});

// @desc    Clear resolved errors (Admin only)
// @route   DELETE /api/errors/resolved
router.delete('/resolved', protect, authorize('admin'), async (req, res) => {
  try {
    await clearResolvedErrors();
    return res.status(200).json({ success: true, message: 'Resolved errors cleared' });
  } catch (err) {
    return res.status(500).json({ success: false, message: err.message });
  }
});

module.exports = router;
