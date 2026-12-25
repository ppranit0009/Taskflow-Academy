const crypto = require('crypto');
const mongoose = require('mongoose');
const ErrorLog = require('../models/ErrorLog');

const MAX_IN_MEMORY_ERRORS = 200;
const memoryErrors = [];

function createFingerprint({ source, message, route, component }) {
  return crypto
    .createHash('sha1')
    .update(`${source}|${message}|${route || ''}|${component || ''}`)
    .digest('hex')
    .slice(0, 16);
}

/**
 * Record an error in the in-memory ring buffer immediately and persist to MongoDB if connected.
 */
async function captureError(payload = {}) {
  const entry = {
    source: payload.source === 'frontend' ? 'frontend' : 'backend',
    severity: ['critical', 'error', 'warning'].includes(payload.severity) ? payload.severity : 'error',
    message: String(payload.message || 'Unknown error').slice(0, 1000),
    stack: payload.stack ? String(payload.stack).slice(0, 4000) : '',
    route: payload.route ? String(payload.route).slice(0, 300) : '',
    component: payload.component ? String(payload.component).slice(0, 200) : '',
    environment: payload.environment || process.env.APP_ENV || process.env.NODE_ENV || 'development',
    userRole: payload.userRole ? String(payload.userRole).slice(0, 40) : undefined,
    userId: payload.userId ? String(payload.userId).slice(0, 80) : undefined,
  };

  const fingerprint = createFingerprint(entry);
  const now = new Date();

  const existing = memoryErrors.find((item) => item.fingerprint === fingerprint && item.status === 'open');
  if (existing) {
    existing.occurrences += 1;
    existing.lastSeenAt = now.toISOString();
    if (entry.stack) existing.stack = entry.stack;
  } else {
    memoryErrors.unshift({
      id: `err-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      fingerprint,
      ...entry,
      status: 'open',
      occurrences: 1,
      createdAt: now.toISOString(),
      lastSeenAt: now.toISOString(),
    });
    if (memoryErrors.length > MAX_IN_MEMORY_ERRORS) {
      memoryErrors.pop();
    }
  }

  if (mongoose.connection.readyState === 1) {
    try {
      await ErrorLog.findOneAndUpdate(
        { fingerprint, status: 'open' },
        {
          $set: { ...entry, lastSeenAt: now },
          $inc: { occurrences: 1 },
          $setOnInsert: { fingerprint, status: 'open' },
        },
        { upsert: true, new: true }
      );
    } catch (dbErr) {
      console.error('[ErrorTracker] Failed to persist error to MongoDB:', dbErr.message);
    }
  }

  return memoryErrors.find((item) => item.fingerprint === fingerprint);
}

async function listTrackedErrors({ status, severity, source } = {}) {
  if (mongoose.connection.readyState === 1) {
    try {
      const query = {};
      if (status && status !== 'all') query.status = status;
      if (severity && severity !== 'all') query.severity = severity;
      if (source && source !== 'all') query.source = source;

      const docs = await ErrorLog.find(query).sort({ lastSeenAt: -1 }).limit(200).lean();
      return docs.map((d) => ({ ...d, id: String(d._id) }));
    } catch (dbErr) {
      console.error('[ErrorTracker] DB query failed, falling back to memory:', dbErr.message);
    }
  }

  return memoryErrors.filter((item) => {
    if (status && status !== 'all' && item.status !== status) return false;
    if (severity && severity !== 'all' && item.severity !== severity) return false;
    if (source && source !== 'all' && item.source !== source) return false;
    return true;
  });
}

async function resolveTrackedError(id) {
  const memItem = memoryErrors.find((item) => item.id === id);
  if (memItem) {
    memItem.status = 'resolved';
  }

  if (mongoose.connection.readyState === 1 && mongoose.Types.ObjectId.isValid(id)) {
    const updated = await ErrorLog.findByIdAndUpdate(
      id,
      { $set: { status: 'resolved' } },
      { new: true }
    ).lean();
    if (updated) return { ...updated, id: String(updated._id) };
  }

  return memItem || null;
}

async function clearResolvedErrors() {
  for (let i = memoryErrors.length - 1; i >= 0; i -= 1) {
    if (memoryErrors[i].status === 'resolved') {
      memoryErrors.splice(i, 1);
    }
  }

  if (mongoose.connection.readyState === 1) {
    await ErrorLog.deleteMany({ status: 'resolved' });
  }
}

module.exports = {
  captureError,
  listTrackedErrors,
  resolveTrackedError,
  clearResolvedErrors,
};
