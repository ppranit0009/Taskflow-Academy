const BASE32_ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
const TOTP_STEP_SECONDS = 30;
const TOTP_DIGITS = 6;
const TWO_FACTOR_STORAGE_KEY = 'taskflow-2fa-store';
const MAX_FAILED_ATTEMPTS = 5;
const LOCK_DURATION_MS = 60 * 1000;

function base32Encode(bytes) {
  let bits = 0;
  let value = 0;
  let output = '';

  for (const byte of bytes) {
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

  return new Uint8Array(bytes);
}

/** Generate a cryptographically random Base32 TOTP secret. */
export function generateBase32Secret(byteLength = 20) {
  const bytes = new Uint8Array(byteLength);
  window.crypto.getRandomValues(bytes);
  return base32Encode(bytes);
}

/** Generate a 6-digit RFC 6238 TOTP token using Web Crypto HMAC-SHA1. */
export async function generateTotpToken(secret, timeStepOffset = 0, timestampMs = Date.now()) {
  const keyBytes = base32Decode(secret);
  const counter = Math.floor(timestampMs / 1000 / TOTP_STEP_SECONDS) + timeStepOffset;

  const counterBytes = new Uint8Array(8);
  let temp = counter;
  for (let i = 7; i >= 0; i -= 1) {
    counterBytes[i] = temp & 0xff;
    temp = Math.floor(temp / 256);
  }

  const cryptoKey = await window.crypto.subtle.importKey(
    'raw',
    keyBytes,
    { name: 'HMAC', hash: 'SHA-1' },
    false,
    ['sign']
  );

  const signature = new Uint8Array(await window.crypto.subtle.sign('HMAC', cryptoKey, counterBytes));
  const offset = signature[signature.length - 1] & 0x0f;
  const binary =
    ((signature[offset] & 0x7f) << 24) |
    ((signature[offset + 1] & 0xff) << 16) |
    ((signature[offset + 2] & 0xff) << 8) |
    (signature[offset + 3] & 0xff);

  return String(binary % 10 ** TOTP_DIGITS).padStart(TOTP_DIGITS, '0');
}

/** Verify a 6-digit TOTP code within +/- `window` 30-second windows. */
export async function verifyTotpToken(secret, token, windowSteps = 1) {
  const normalized = String(token || '').replace(/\s+/g, '');
  if (!/^\d{6}$/.test(normalized) || !secret) {
    return false;
  }

  for (let offset = -windowSteps; offset <= windowSteps; offset += 1) {
    const expected = await generateTotpToken(secret, offset);
    if (expected === normalized) {
      return true;
    }
  }

  return false;
}

/** Build an otpauth:// URI compatible with Google Authenticator, Authy, and Microsoft Authenticator. */
export function buildOtpAuthUrl({ issuer = 'TaskFlow Academy', accountName, secret }) {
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

export function normalizeBackupCode(code) {
  return String(code || '')
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '');
}

export async function hashBackupCode(code) {
  const data = new TextEncoder().encode(normalizeBackupCode(code));
  const digest = new Uint8Array(await window.crypto.subtle.digest('SHA-256', data));
  return Array.from(digest, (b) => b.toString(16).padStart(2, '0')).join('');
}

export function generateBackupCodes(count = 8) {
  const charset = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const codes = [];

  for (let i = 0; i < count; i += 1) {
    const bytes = new Uint8Array(8);
    window.crypto.getRandomValues(bytes);
    let raw = '';
    for (let j = 0; j < 8; j += 1) {
      raw += charset[bytes[j] % charset.length];
    }
    codes.push(`${raw.slice(0, 4)}-${raw.slice(4)}`);
  }

  return codes;
}

function readTwoFactorStore() {
  try {
    const raw = localStorage.getItem(TWO_FACTOR_STORAGE_KEY);
    return raw ? JSON.parse(raw) : {};
  } catch {
    return {};
  }
}

function writeTwoFactorStore(store) {
  localStorage.setItem(TWO_FACTOR_STORAGE_KEY, JSON.stringify(store));
}

export function getTwoFactorStatus(userId) {
  if (!userId) {
    return { enabled: false, enabledAt: null, backupCodesRemaining: 0, remainingLockSeconds: 0 };
  }
  const store = readTwoFactorStore();
  const entry = store[userId];
  if (!entry || !entry.enabled) {
    return { enabled: false, enabledAt: null, backupCodesRemaining: 0, remainingLockSeconds: 0 };
  }

  const lockedUntilMs = entry.lockUntil ? new Date(entry.lockUntil).getTime() : 0;
  const remainingLockSeconds = lockedUntilMs > Date.now() ? Math.ceil((lockedUntilMs - Date.now()) / 1000) : 0;

  return {
    enabled: true,
    enabledAt: entry.enabledAt || null,
    backupCodesRemaining: (entry.backupCodes || []).filter((c) => !c.used).length,
    remainingLockSeconds,
  };
}

export async function enableUserTwoFactor(userId, secret) {
  const rawCodes = generateBackupCodes(8);
  const hashedCodes = await Promise.all(
    rawCodes.map(async (raw) => ({
      codeHash: await hashBackupCode(raw),
      used: false,
    }))
  );

  const store = readTwoFactorStore();
  store[userId] = {
    enabled: true,
    secret,
    backupCodes: hashedCodes,
    failedAttempts: 0,
    lockUntil: null,
    enabledAt: new Date().toISOString(),
  };
  writeTwoFactorStore(store);

  return rawCodes;
}

export async function regenerateUserBackupCodes(userId, totpCode) {
  const store = readTwoFactorStore();
  const entry = store[userId];
  if (!entry || !entry.enabled) {
    throw new Error('Two-factor authentication is not enabled.');
  }

  const valid = await verifyTotpToken(entry.secret, totpCode);
  if (!valid) {
    throw new Error('Invalid 6-digit authenticator code.');
  }

  const rawCodes = generateBackupCodes(8);
  entry.backupCodes = await Promise.all(
    rawCodes.map(async (raw) => ({
      codeHash: await hashBackupCode(raw),
      used: false,
    }))
  );
  writeTwoFactorStore(store);
  return rawCodes;
}

export function disableUserTwoFactor(userId) {
  const store = readTwoFactorStore();
  delete store[userId];
  writeTwoFactorStore(store);
}

export async function verifyUserTwoFactorChallenge(userId, code) {
  const store = readTwoFactorStore();
  const entry = store[userId];
  if (!entry || !entry.enabled) {
    return { valid: false, error: 'Two-factor authentication is not configured.' };
  }

  const lockedUntilMs = entry.lockUntil ? new Date(entry.lockUntil).getTime() : 0;
  if (lockedUntilMs > Date.now()) {
    const lockedSeconds = Math.ceil((lockedUntilMs - Date.now()) / 1000);
    return {
      valid: false,
      lockedSeconds,
      error: `Too many invalid attempts. Please wait ${lockedSeconds}s before trying again.`,
    };
  }

  const totpValid = await verifyTotpToken(entry.secret, code);
  if (totpValid) {
    entry.failedAttempts = 0;
    entry.lockUntil = null;
    writeTwoFactorStore(store);
    return { valid: true, usedBackup: false };
  }

  const normalizedBackup = normalizeBackupCode(code);
  if (normalizedBackup.length === 8 && Array.isArray(entry.backupCodes)) {
    const candidateHash = await hashBackupCode(normalizedBackup);
    const match = entry.backupCodes.find((b) => !b.used && b.codeHash === candidateHash);
    if (match) {
      match.used = true;
      match.usedAt = new Date().toISOString();
      entry.failedAttempts = 0;
      entry.lockUntil = null;
      writeTwoFactorStore(store);
      return { valid: true, usedBackup: true };
    }
  }

  const nextAttempts = (entry.failedAttempts || 0) + 1;
  entry.failedAttempts = nextAttempts;

  if (nextAttempts >= MAX_FAILED_ATTEMPTS) {
    entry.lockUntil = new Date(Date.now() + LOCK_DURATION_MS).toISOString();
    entry.failedAttempts = 0;
    writeTwoFactorStore(store);
    return {
      valid: false,
      lockedSeconds: Math.ceil(LOCK_DURATION_MS / 1000),
      error: 'Too many invalid 2FA codes. Verification is locked for 60 seconds.',
    };
  }

  writeTwoFactorStore(store);
  const remaining = MAX_FAILED_ATTEMPTS - nextAttempts;
  return {
    valid: false,
    attemptsRemaining: remaining,
    error: `Invalid authentication code (${remaining} ${remaining === 1 ? 'attempt' : 'attempts'} left before temporary lock).`,
  };
}
