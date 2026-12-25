const express = require('express');
const User = require('../models/User');
const { protect, authorize } = require('../middleware/auth');
const { requireSelfOrAdmin } = require('../middleware/rowLevelSecurity');

const router = express.Router();

router.use(protect);

// @desc    Get authenticated user's own profile
// @route   GET /api/users/profile
router.get('/profile', async (req, res) => {
  try {
    const user = await User.findById(req.user._id).populate('enrolledClasses', 'name code grade section');
    if (!user) {
      return res.status(404).json({ success: false, message: 'User not found' });
    }
    return res.status(200).json({ success: true, data: user });
  } catch (error) {
    return res.status(500).json({ success: false, message: 'Server error', error: error.message });
  }
});

// @desc    Update authenticated user's own safe profile fields
// @route   PUT /api/users/profile
router.put('/profile', async (req, res) => {
  try {
    const allowedProfileFields = ['phone', 'linkedin', 'avatar', 'isComplete'];
    const update = {};

    if (typeof req.body.name === 'string' && req.body.name.trim()) {
      update.name = req.body.name.trim();
    }

    if (req.body.profile && typeof req.body.profile === 'object') {
      for (const key of allowedProfileFields) {
        if (req.body.profile[key] !== undefined) {
          update[`profile.${key}`] = req.body.profile[key];
        }
      }
    }

    const updated = await User.findByIdAndUpdate(
      req.user._id,
      { $set: update },
      { new: true, runValidators: true }
    );

    return res.status(200).json({ success: true, data: updated });
  } catch (error) {
    return res.status(400).json({ success: false, message: error.message });
  }
});

// @desc    List users (Admin only)
// @route   GET /api/users
router.get('/', authorize('admin'), async (req, res) => {
  try {
    const users = await User.find({}).sort({ createdAt: -1 });
    return res.status(200).json({ success: true, count: users.length, data: users });
  } catch (error) {
    return res.status(500).json({ success: false, message: 'Server error', error: error.message });
  }
});

// @desc    Get single user (Self or Admin only)
// @route   GET /api/users/:id
router.get('/:id', requireSelfOrAdmin('id'), async (req, res) => {
  try {
    const user = await User.findById(req.params.id);
    if (!user) {
      return res.status(404).json({ success: false, message: 'User not found' });
    }
    return res.status(200).json({ success: true, data: user });
  } catch (error) {
    return res.status(500).json({ success: false, message: 'Server error', error: error.message });
  }
});

module.exports = router;
