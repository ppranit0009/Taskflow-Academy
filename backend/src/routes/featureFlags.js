const express = require('express');
const { protect, authorize } = require('../middleware/auth');
const {
  getFeatureFlags,
  setFeatureFlag,
  resetFeatureFlags,
} = require('../services/featureFlags');

const router = express.Router();

// @desc    Get active feature flags for frontend & services
// @route   GET /api/feature-flags
// @access  Public
router.get('/', (req, res) => {
  return res.status(200).json({
    success: true,
    environment: process.env.APP_ENV || process.env.NODE_ENV || 'development',
    data: getFeatureFlags(),
  });
});

// @desc    Toggle a feature flag (instant kill-switch)
// @route   PUT /api/feature-flags/:key
// @access  Private (Admin only)
router.put('/:key', protect, authorize('admin'), (req, res) => {
  const { enabled } = req.body || {};
  if (typeof enabled !== 'boolean') {
    return res.status(400).json({ success: false, message: '`enabled` boolean is required' });
  }

  const updated = setFeatureFlag(req.params.key, enabled, req.user?.id || 'admin');
  if (!updated) {
    return res.status(404).json({ success: false, message: 'Unknown feature flag key' });
  }

  return res.status(200).json({ success: true, data: updated });
});

// @desc    Reset all feature flags to defaults
// @route   POST /api/feature-flags/reset
// @access  Private (Admin only)
router.post('/reset', protect, authorize('admin'), (req, res) => {
  return res.status(200).json({ success: true, data: resetFeatureFlags() });
});

module.exports = router;
