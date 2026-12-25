import { APP_ENV, getScopedEnvKey } from '../utils/env';

const API_BASE_URL = import.meta.env.VITE_API_URL || 'http://localhost:5000/api';
const ERROR_STORAGE_KEY = getScopedEnvKey('taskflow-error-logs');
const MAX_LOCAL_ERRORS = 100;
export const ERROR_CAPTURED_EVENT = 'taskflow:error-captured';

function readLocalErrors() {
  try {
    const raw = localStorage.getItem(ERROR_STORAGE_KEY);
    return raw ? JSON.parse(raw) : [];
  } catch {
    return [];
  }
}

function writeLocalErrors(list) {
  try {
    localStorage.setItem(ERROR_STORAGE_KEY, JSON.stringify(list.slice(0, MAX_LOCAL_ERRORS)));
  } catch {
    // Ignore storage quota errors
  }
}

function getActiveUserSummary() {
  try {
    const raw = localStorage.getItem(getScopedEnvKey('taskflow-activeUser')) || localStorage.getItem('taskflow-activeUser');
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return { userId: parsed?.id, userRole: parsed?.role };
  } catch {
    return {};
  }
}

/**
 * Capture and deduplicate client-side errors immediately so admins see issues before users report them.
 */
export function captureFrontendError({
  message,
  stack = '',
  component = '',
  route = typeof window !== 'undefined' ? window.location.pathname : '',
  severity = 'error',
} = {}) {
  const normalizedMessage = String(message || 'Unknown error').slice(0, 1000);
  const { userId, userRole } = getActiveUserSummary();
  const fingerprint = `${normalizedMessage}|${component}|${route}`;
  const now = new Date().toISOString();

  const list = readLocalErrors();
  const existing = list.find((item) => item.fingerprint === fingerprint && item.status === 'open');
  let recorded;

  if (existing) {
    existing.occurrences += 1;
    existing.lastSeenAt = now;
    if (stack) existing.stack = String(stack).slice(0, 4000);
    recorded = existing;
  } else {
    recorded = {
      id: `fe-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      fingerprint,
      source: 'frontend',
      severity,
      message: normalizedMessage,
      stack: String(stack || '').slice(0, 4000),
      component,
      route,
      environment: APP_ENV,
      userId,
      userRole,
      status: 'open',
      occurrences: 1,
      createdAt: now,
      lastSeenAt: now,
    };
    list.unshift(recorded);
  }

  writeLocalErrors(list);

  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent(ERROR_CAPTURED_EVENT, { detail: recorded }));

    // Best-effort remote reporting to backend error tracker
    fetch(`${API_BASE_URL}/errors/report`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      keepalive: true,
      body: JSON.stringify({
        message: normalizedMessage,
        stack: recorded.stack,
        component,
        route,
        severity,
        environment: APP_ENV,
        userId,
        userRole,
      }),
    }).catch(() => {});
  }

  return recorded;
}

export function getLocalTrackedErrors() {
  return readLocalErrors();
}

export function resolveLocalError(id) {
  const next = readLocalErrors().map((item) =>
    item.id === id ? { ...item, status: 'resolved' } : item
  );
  writeLocalErrors(next);
  return next;
}

export function clearResolvedLocalErrors() {
  const next = readLocalErrors().filter((item) => item.status !== 'resolved');
  writeLocalErrors(next);
  return next;
}

let trackingInitialized = false;

/** Attach global window error and unhandled Promise rejection listeners once on startup. */
export function initGlobalErrorTracking() {
  if (trackingInitialized || typeof window === 'undefined') return;
  trackingInitialized = true;

  window.addEventListener('error', (event) => {
    captureFrontendError({
      message: event.message || 'Uncaught window error',
      stack: event.error?.stack || `${event.filename || ''}:${event.lineno || 0}:${event.colno || 0}`,
      component: 'window.onerror',
      severity: 'critical',
    });
  });

  window.addEventListener('unhandledrejection', (event) => {
    const reason = event.reason;
    captureFrontendError({
      message: reason instanceof Error ? reason.message : String(reason || 'Unhandled promise rejection'),
      stack: reason instanceof Error ? reason.stack : '',
      component: 'unhandledrejection',
      severity: 'error',
    });
  });
}
