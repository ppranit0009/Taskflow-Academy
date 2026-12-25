const crypto = require('crypto');
const jwt = require('jsonwebtoken');
const User = require('../models/User');
const {
  generateBase32Secret,
  verifyTotpToken,
  buildOtpAuthUrl,
  normalizeBackupCode,
  hashBackupCode,
  generateBackupCodes,
} = require('../utils/totp');

const MAX_2FA_ATTEMPTS = 5;
const LOCK_DURATION_MS = 5 * 60 * 1000;

const getJwtSecret = () => process.env.JWT_SECRET || 'fallback_secret';

// Generate full session JWT Token
const generateToken = (id) => {
  return jwt.sign({ id, purpose: 'session' }, getJwtSecret(), {
    expiresIn: process.env.JWT_EXPIRE || '30d',
  });
};

// Generate short-lived 2FA challenge token
const generateChallengeToken = (id) => {
  return jwt.sign({ id, purpose: '2fa-challenge' }, getJwtSecret(), {
    expiresIn: '5m',
  });
};

const formatUserResponse = (user) => ({
  id: user._id,
  name: user.name,
  email: user.email,
  role: user.role,
  studentId: user.id,
  profile: user.profile,
  enrolledClasses: user.enrolledClasses,
  twoFactorEnabled: Boolean(user.twoFactor?.enabled),
});

const verifyTotpOrBackupCode = (user, code) => {
  if (verifyTotpToken(user.twoFactor?.secret, code)) {
    return { valid: true, usedBackup: false };
  }

  const normalized = normalizeBackupCode(code);
  if (normalized.length === 8 && Array.isArray(user.twoFactor?.backupCodes)) {
    const candidateHash = Buffer.from(hashBackupCode(normalized), 'hex');
    const match = user.twoFactor.backupCodes.find((entry) => {
      if (entry.used || !entry.codeHash) return false;
      const storedHash = Buffer.from(entry.codeHash, 'hex');
      return storedHash.length === candidateHash.length && crypto.timingSafeEqual(storedHash, candidateHash);
    });

    if (match) {
      match.used = true;
      match.usedAt = new Date();
      return { valid: true, usedBackup: true };
    }
  }

  return { valid: false, usedBackup: false };
};

// @desc    Register user
// @route   POST /api/auth/register
// @access  Public
const register = async (req, res) => {
  try {
    const { name, email, password, role, id } = req.body;
    const normalizedRole = role || 'student';
    const userId = id || `${normalizedRole === 'teacher' ? 'T' : normalizedRole === 'classTeacher' ? 'CT' : 'S'}${Date.now().toString().slice(-5)}`;

    // Check if user exists
    const existingUser = await User.findOne({ $or: [{ email }, { id: userId }] });
    if (existingUser) {
      return res.status(400).json({
        message: 'User already exists with this email or ID'
      });
    }

    // Create user
    const user = await User.create({
      name,
      email,
      password,
      role: normalizedRole,
      id: userId
    });

    // Generate token
    const token = generateToken(user._id);

    res.status(201).json({
      success: true,
      token,
      user: formatUserResponse(user)
    });
  } catch (error) {
    res.status(500).json({
      message: 'Server error',
      error: error.message
    });
  }
};

// @desc    Login user (returns 2FA challenge if 2FA is enabled)
// @route   POST /api/auth/login
// @access  Public
const login = async (req, res) => {
  try {
    const { email, id, userId, password } = req.body;
    const identifier = email || id || userId;

    // Validate identifier & password
    if (!identifier || !password) {
      return res.status(400).json({
        message: 'Please provide User ID or email and password'
      });
    }

    const query = String(identifier).includes('@')
      ? { email: String(identifier).trim().toLowerCase() }
      : { id: String(identifier).trim() };

    const user = await User.findOne(query).select('+password');

    if (!user || !(await user.comparePassword(password))) {
      return res.status(401).json({
        message: 'Invalid credentials'
      });
    }

    if (user.twoFactor?.enabled) {
      const tempToken = generateChallengeToken(user._id);
      return res.status(200).json({
        success: true,
        requiresTwoFactor: true,
        tempToken,
        user: {
          id: user._id,
          name: user.name,
          role: user.role,
          studentId: user.id,
        }
      });
    }

    // Generate token
    const token = generateToken(user._id);

    res.status(200).json({
      success: true,
      requiresTwoFactor: false,
      token,
      user: formatUserResponse(user)
    });
  } catch (error) {
    res.status(500).json({
      message: 'Server error',
      error: error.message
    });
  }
};

// @desc    Verify 2FA TOTP or backup code to complete login
// @route   POST /api/auth/2fa/verify-login
// @access  Public (requires short-lived tempToken)
const verifyTwoFactorLogin = async (req, res) => {
  try {
    const { tempToken, code } = req.body;
    if (!tempToken || !code) {
      return res.status(400).json({
        message: 'Verification token and 2FA code are required'
      });
    }

    let decoded;
    try {
      decoded = jwt.verify(tempToken, getJwtSecret());
    } catch {
      return res.status(401).json({
        message: '2FA session expired. Please sign in again.'
      });
    }

    if (decoded.purpose !== '2fa-challenge') {
      return res.status(401).json({ message: 'Invalid verification token' });
    }

    const user = await User.findById(decoded.id).select('+twoFactor.secret');
    if (!user || !user.twoFactor?.enabled) {
      return res.status(400).json({ message: 'Two-factor authentication is not enabled for this user' });
    }

    if (user.twoFactor.lockUntil && user.twoFactor.lockUntil > new Date()) {
      const remainingSecs = Math.ceil((user.twoFactor.lockUntil.getTime() - Date.now()) / 1000);
      return res.status(429).json({
        message: `Too many invalid 2FA attempts. Try again in ${remainingSecs} seconds.`
      });
    }

    const { valid, usedBackup } = verifyTotpOrBackupCode(user, code);
    if (!valid) {
      const attempts = (user.twoFactor.failedAttempts || 0) + 1;
      user.twoFactor.failedAttempts = attempts;
      if (attempts >= MAX_2FA_ATTEMPTS) {
        user.twoFactor.lockUntil = new Date(Date.now() + LOCK_DURATION_MS);
        user.twoFactor.failedAttempts = 0;
      }
      await user.save();

      return res.status(401).json({
        message: attempts >= MAX_2FA_ATTEMPTS
          ? 'Too many invalid 2FA codes. Verification temporarily locked for 5 minutes.'
          : 'Invalid authentication code. Check your authenticator app or use a backup code.'
      });
    }

    user.twoFactor.failedAttempts = 0;
    user.twoFactor.lockUntil = undefined;
    await user.save();

    const token = generateToken(user._id);
    return res.status(200).json({
      success: true,
      usedBackupCode: usedBackup,
      token,
      user: formatUserResponse(user)
    });
  } catch (error) {
    return res.status(500).json({
      message: 'Server error',
      error: error.message
    });
  }
};

// @desc    Get 2FA status for current user
// @route   GET /api/auth/2fa/status
// @access  Private
const getTwoFactorStatus = async (req, res) => {
  try {
    const user = await User.findById(req.user.id);
    const backupCodesRemaining = (user.twoFactor?.backupCodes || []).filter((c) => !c.used).length;

    return res.status(200).json({
      success: true,
      enabled: Boolean(user.twoFactor?.enabled),
      enabledAt: user.twoFactor?.enabledAt || null,
      backupCodesRemaining,
    });
  } catch (error) {
    return res.status(500).json({ message: 'Server error', error: error.message });
  }
};

// @desc    Generate pending 2FA secret and otpauth URI
// @route   POST /api/auth/2fa/setup
// @access  Private
const setupTwoFactor = async (req, res) => {
  try {
    const user = await User.findById(req.user.id).select('+twoFactor.pendingSecret');
    const secret = generateBase32Secret();

    user.twoFactor = user.twoFactor || {};
    user.twoFactor.pendingSecret = secret;
    await user.save();

    const otpauthUrl = buildOtpAuthUrl({
      issuer: 'TaskFlow Academy',
      accountName: user.email || user.id,
      secret,
    });

    return res.status(200).json({
      success: true,
      secret,
      otpauthUrl,
    });
  } catch (error) {
    return res.status(500).json({ message: 'Server error', error: error.message });
  }
};

// @desc    Verify first TOTP token and enable 2FA
// @route   POST /api/auth/2fa/enable
// @access  Private
const enableTwoFactor = async (req, res) => {
  try {
    const { code } = req.body;
    const user = await User.findById(req.user.id).select('+twoFactor.pendingSecret +twoFactor.secret');

    if (!user.twoFactor?.pendingSecret) {
      return res.status(400).json({ message: 'Please initiate 2FA setup first.' });
    }

    if (!verifyTotpToken(user.twoFactor.pendingSecret, code)) {
      return res.status(400).json({ message: 'Invalid 6-digit code. Please verify your authenticator clock and try again.' });
    }

    const rawBackupCodes = generateBackupCodes(8);
    user.twoFactor.secret = user.twoFactor.pendingSecret;
    user.twoFactor.pendingSecret = undefined;
    user.twoFactor.enabled = true;
    user.twoFactor.enabledAt = new Date();
    user.twoFactor.failedAttempts = 0;
    user.twoFactor.lockUntil = undefined;
    user.twoFactor.backupCodes = rawBackupCodes.map((raw) => ({
      codeHash: hashBackupCode(raw),
      used: false,
    }));

    await user.save();

    return res.status(200).json({
      success: true,
      message: 'Two-factor authentication enabled successfully.',
      backupCodes: rawBackupCodes,
    });
  } catch (error) {
    return res.status(500).json({ message: 'Server error', error: error.message });
  }
};

// @desc    Disable 2FA (requires password and valid TOTP/backup code)
// @route   POST /api/auth/2fa/disable
// @access  Private
const disableTwoFactor = async (req, res) => {
  try {
    const { password, code } = req.body;
    if (!password || !code) {
      return res.status(400).json({ message: 'Current password and 2FA code are required to disable 2FA.' });
    }

    const user = await User.findById(req.user.id).select('+password +twoFactor.secret');
    if (!user.twoFactor?.enabled) {
      return res.status(400).json({ message: 'Two-factor authentication is not enabled.' });
    }

    if (!(await user.comparePassword(password))) {
      return res.status(401).json({ message: 'Incorrect password.' });
    }

    const { valid } = verifyTotpOrBackupCode(user, code);
    if (!valid) {
      return res.status(401).json({ message: 'Invalid 2FA or backup code.' });
    }

    user.twoFactor = {
      enabled: false,
      backupCodes: [],
      failedAttempts: 0,
    };
    await user.save();

    return res.status(200).json({
      success: true,
      message: 'Two-factor authentication disabled.',
    });
  } catch (error) {
    return res.status(500).json({ message: 'Server error', error: error.message });
  }
};

// @desc    Regenerate backup recovery codes
// @route   POST /api/auth/2fa/backup-codes
// @access  Private
const regenerateBackupCodes = async (req, res) => {
  try {
    const { code } = req.body;
    const user = await User.findById(req.user.id).select('+twoFactor.secret');
    if (!user.twoFactor?.enabled) {
      return res.status(400).json({ message: 'Enable 2FA before regenerating backup codes.' });
    }

    if (!verifyTotpToken(user.twoFactor.secret, code)) {
      return res.status(401).json({ message: 'Invalid 6-digit authenticator code.' });
    }

    const rawBackupCodes = generateBackupCodes(8);
    user.twoFactor.backupCodes = rawBackupCodes.map((raw) => ({
      codeHash: hashBackupCode(raw),
      used: false,
    }));
    await user.save();

    return res.status(200).json({
      success: true,
      backupCodes: rawBackupCodes,
    });
  } catch (error) {
    return res.status(500).json({ message: 'Server error', error: error.message });
  }
};

// @desc    Get current user
// @route   GET /api/auth/me
// @access  Private
const getMe = async (req, res) => {
  try {
    const user = await User.findById(req.user.id);

    res.status(200).json({
      success: true,
      user: formatUserResponse(user)
    });
  } catch (error) {
    res.status(500).json({
      message: 'Server error',
      error: error.message
    });
  }
};

module.exports = {
  register,
  login,
  getMe,
  verifyTwoFactorLogin,
  getTwoFactorStatus,
  setupTwoFactor,
  enableTwoFactor,
  disableTwoFactor,
  regenerateBackupCodes,
};
