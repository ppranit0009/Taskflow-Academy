const express = require('express');
const { rateLimit } = require('express-rate-limit');
const {
  register,
  login,
  getMe,
  verifyTwoFactorLogin,
  getTwoFactorStatus,
  setupTwoFactor,
  enableTwoFactor,
  disableTwoFactor,
  regenerateBackupCodes,
} = require('../controllers/authController');
const { protect } = require('../middleware/auth');

const router = express.Router();

const twoFactorLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 20,
  message: { message: 'Too many verification attempts. Please try again later.' },
});

router.post('/register', register);
router.post('/login', login);
router.post('/2fa/verify-login', twoFactorLimiter, verifyTwoFactorLogin);

router.get('/me', protect, getMe);
router.get('/2fa/status', protect, getTwoFactorStatus);
router.post('/2fa/setup', protect, setupTwoFactor);
router.post('/2fa/enable', protect, enableTwoFactor);
router.post('/2fa/disable', protect, disableTwoFactor);
router.post('/2fa/backup-codes', protect, regenerateBackupCodes);

module.exports = router;
