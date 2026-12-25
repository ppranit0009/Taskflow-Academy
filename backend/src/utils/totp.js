const crypto = require('crypto');

const BASE32_ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
const TOTP_STEP_SECONDS = 30;
const TOTP_DIGITS = 6;

function base32Encode(buffer) {
  let bits = 0;
  let value = 0;
  let output = '';

  for (const byte of buffer) {
    value = (value << 8) | byte;
    bits += 8;

    while (bits >= 5) {
      output += BASE32_ALPHABET[(value >>> (bits - 5)) & 31];
      bits -= 5;
    }
  }

  if (bits > 0) {
    output += BASE32_ALPHABET[(value << (5 - bits)) & 31];
  }

  return output;
}

function base32Decode(base32) {
  const cleaned = String(base32 || '')
    .toUpperCase()
    .replace(/=+$/g, '')
    .replace(/[^A-Z2-7]/g, '');

  let bits = 0;
  let value = 0;
  const bytes = [];

  for (const char of cleaned) {
    const idx = BASE32_ALPHABET.indexOf(char);
    if (idx === -1) continue;

    value = (value << 5) | idx;
    bits += 5;

    if (bits >= 8) {
      bytes.push((value >>> (bits - 8)) & 0xff);
      bits -= 8;
    }
  }

  return Buffer.from(bytes);
}

/** Generate a cryptographically random Base32 TOTP secret. */
function generateBase32Secret(byteLength = 20) {
  return base32Encode(crypto.randomBytes(byteLength));
}

/** Generate a 6-digit RFC 6238 TOTP token for the given step offset. */
function generateTotpToken(secret, timeStepOffset = 0, timestampMs = Date.now()) {
  const key = base32Decode(secret);
  const counter = Math.floor(timestampMs / 1000 / TOTP_STEP_SECONDS) + timeStepOffset;
  const counterBuffer = Buffer.alloc(8);
  counterBuffer.writeBigUInt64BE(BigInt(counter));

  const hmac = crypto.createHmac('sha1', key).update(counterBuffer).digest();
  const offset = hmac[hmac.length - 1] & 0x0f;
  const binary =
    ((hmac[offset] & 0x7f) << 24) |
    ((hmac[offset + 1] & 0xff) << 16) |
    ((hmac[offset + 2] & 0xff) << 8) |
    (hmac[offset + 3] & 0xff);

  const otp = binary % 10 ** TOTP_DIGITS;
  return String(otp).padStart(TOTP_DIGITS, '0');
}

/** Verify a 6-digit TOTP token within +/- `window` 30s time steps using constant-time equality. */
function verifyTotpToken(secret, token, window = 1) {
  const normalized = String(token || '').replace(/\s+/g, '');
  if (!/^\d{6}$/.test(normalized) || !secret) {
    return false;
  }

  const targetBuf = Buffer.from(normalized, 'utf8');
  for (let offset = -window; offset <= window; offset += 1) {
    const expected = generateTotpToken(secret, offset);
    const expectedBuf = Buffer.from(expected, 'utf8');
    if (expectedBuf.length === targetBuf.length && crypto.timingSafeEqual(expectedBuf, targetBuf)) {
      return true;
    }
  }

  return false;
}

/** Build an otpauth:// URI compatible with Google Authenticator, Authy, and 1Password. */
function buildOtpAuthUrl({ issuer = 'TaskFlow Academy', accountName, secret }) {
  const label = encodeURIComponent(`${issuer}:${accountName}`);
  const params = new URLSearchParams({
    secret,
    issuer,
    algorithm: 'SHA1',
    digits: String(TOTP_DIGITS),
    period: String(TOTP_STEP_SECONDS),
  });
  return `otpauth://totp/${label}?${params.toString()}`;
}

/** Normalize a backup recovery code before hashing or comparison. */
function normalizeBackupCode(code) {
  return String(code || '')
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '');
}

/** Hash a backup code with SHA-256 so plaintext recovery codes are never stored. */
function hashBackupCode(code) {
  return crypto
    .createHash('sha256')
    .update(normalizeBackupCode(code))
    .digest('hex');
}

/** Generate human-readable XXXX-XXXX one-time backup recovery codes. */
function generateBackupCodes(count = 8) {
  const charset = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const codes = [];

  for (let i = 0; i < count; i += 1) {
    const bytes = crypto.randomBytes(8);
    let raw = '';
    for (let j = 0; j < 8; j += 1) {
      raw += charset[bytes[j] % charset.length];
    }
    codes.push(`${raw.slice(0, 4)}-${raw.slice(4)}`);
  }

  return codes;
}

module.exports = {
  generateBase32Secret,
  generateTotpToken,
  verifyTotpToken,
  buildOtpAuthUrl,
  normalizeBackupCode,
  hashBackupCode,
  generateBackupCodes,
};
