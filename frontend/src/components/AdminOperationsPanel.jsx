import React, { useEffect, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  Bug,
  CheckCircle2,
  Power,
  RefreshCw,
  RotateCcw,
  Server,
  Sliders,
  Trash2,
} from 'lucide-react';
import {
  captureFrontendError,
  clearResolvedLocalErrors,
  ERROR_CAPTURED_EVENT,
  getLocalTrackedErrors,
  resolveLocalError,
} from '../services/errorTracker';
import { useFeatureFlags } from '../context/FeatureFlagContext';
import { useToast } from '../context/ToastContext';
import { APP_ENV } from '../utils/env';

const API_BASE_URL = import.meta.env.VITE_API_URL || 'http://localhost:5000/api';

/** Admin Error Tracking console (surfaces frontend & backend errors before users report them). */
export function ErrorTrackingPanel() {
  const toast = useToast();
  const [errors, setErrors] = useState(getLocalTrackedErrors);
  const [statusFilter, setStatusFilter] = useState('all');
  const [expandedId, setExpandedId] = useState(null);

  const refreshErrors = async () => {
    const local = getLocalTrackedErrors();
    setErrors(local);

    const token = localStorage.getItem('taskflow-token');
    if (token) {
      try {
        const res = await fetch(`${API_BASE_URL}/errors`, {
          headers: { Authorization: `Bearer ${token}` },
        });
        if (res.ok) {
          const payload = await res.json();
          if (Array.isArray(payload.data)) {
            const byKey = new Map();
            [...payload.data, ...local].forEach((item) => byKey.set(item.fingerprint || item.id, item));
            setErrors(Array.from(byKey.values()));
          }
        }
      } catch {
        // Offline / local mode fallback already populated
      }
    }
  };

  useEffect(() => {
    const handler = () => setErrors(getLocalTrackedErrors());
    window.addEventListener(ERROR_CAPTURED_EVENT, handler);
    return () => window.removeEventListener(ERROR_CAPTURED_EVENT, handler);
  }, []);

  const handleResolve = async (id) => {
    const updated = resolveLocalError(id);
    setErrors(updated);
    const token = localStorage.getItem('taskflow-token');
    if (token) {
      fetch(`${API_BASE_URL}/errors/${id}/resolve`, {
        method: 'PATCH',
        headers: { Authorization: `Bearer ${token}` },
      }).catch(() => {});
    }
    toast.success('Error marked as resolved.');
  };

  const handleClearResolved = () => {
    const remaining = clearResolvedLocalErrors();
    setErrors(remaining);
    toast.info('Resolved errors cleared.');
  };

  const handleSimulateError = () => {
    captureFrontendError({
      message: 'Sample tracked error (diagnostic test)',
      component: 'AdminErrorTrackingPanel',
      severity: 'warning',
      stack: 'Error: Sample diagnostic stack trace\n  at AdminOperationsPanel.jsx',
    });
    setErrors(getLocalTrackedErrors());
    toast.warning('Test error captured into Error Tracking!');
  };

  const filtered = errors.filter((e) => statusFilter === 'all' || e.status === statusFilter);
  const openCount = errors.filter((e) => e.status === 'open').length;

  return (
    <div className="bg-white dark:bg-slate-900 rounded-2xl p-6 border border-slate-200 dark:border-slate-800 shadow-lg space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h3 className="text-xl font-bold text-slate-900 dark:text-white flex items-center gap-2">
            <Bug className="w-6 h-6 text-red-500" />
            Proactive Error Tracking
            {openCount > 0 && (
              <span className="px-2.5 py-0.5 rounded-full text-xs font-bold bg-red-100 text-red-700 dark:bg-red-900/40 dark:text-red-300">
                {openCount} Open
              </span>
            )}
          </h3>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
            Automatically captures React crashes, unhandled rejections, and API errors in real time.
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={handleSimulateError}
            className="px-3 py-2 rounded-lg bg-amber-100 dark:bg-amber-900/30 text-amber-800 dark:text-amber-300 text-xs font-semibold hover:bg-amber-200 dark:hover:bg-amber-900/50 transition-colors"
          >
            Test Capture
          </button>
          <button
            type="button"
            onClick={refreshErrors}
            className="px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 text-xs font-semibold hover:bg-slate-50 dark:hover:bg-slate-800 flex items-center gap-1.5"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            Refresh
          </button>
          <button
            type="button"
            onClick={handleClearResolved}
            className="px-3 py-2 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 text-xs font-semibold hover:bg-slate-200 dark:hover:bg-slate-700 flex items-center gap-1.5"
          >
            <Trash2 className="w-3.5 h-3.5" />
            Clear Resolved
          </button>
        </div>
      </div>

      <div className="flex gap-2">
        {['all', 'open', 'resolved'].map((filter) => (
          <button
            key={filter}
            type="button"
            onClick={() => setStatusFilter(filter)}
            className={`px-3 py-1.5 rounded-lg text-xs font-semibold capitalize transition-colors ${
              statusFilter === filter
                ? 'bg-indigo-600 text-white'
                : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'
            }`}
          >
            {filter}
          </button>
        ))}
      </div>

      {filtered.length === 0 ? (
        <div className="text-center py-12 border border-dashed border-slate-200 dark:border-slate-700 rounded-xl">
          <CheckCircle2 className="w-12 h-12 text-emerald-500 mx-auto mb-3" />
          <p className="font-semibold text-slate-900 dark:text-white">No tracked errors</p>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
            All monitored frontend and backend flows are clean.
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {filtered.map((err) => (
            <div
              key={err.id}
              className={`p-4 rounded-xl border ${
                err.status === 'resolved'
                  ? 'bg-slate-50 dark:bg-slate-800/40 border-slate-200 dark:border-slate-800 opacity-75'
                  : 'bg-red-50/40 dark:bg-red-950/10 border-red-200 dark:border-red-900/50'
              }`}
            >
              <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                <div className="space-y-1 flex-1 min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className={`px-2 py-0.5 rounded-full text-[11px] font-bold uppercase ${
                      err.severity === 'critical'
                        ? 'bg-red-600 text-white'
                        : err.severity === 'warning'
                          ? 'bg-amber-500 text-white'
                          : 'bg-orange-500 text-white'
                    }`}>
                      {err.severity}
                    </span>
                    <span className="px-2 py-0.5 rounded-full text-[11px] font-semibold bg-slate-200 dark:bg-slate-700 text-slate-700 dark:text-slate-200">
                      {err.source}
                    </span>
                    <span className="text-xs text-slate-500 dark:text-slate-400">
                      {err.occurrences}× • {new Date(err.lastSeenAt).toLocaleString()}
                    </span>
                  </div>
                  <p className="font-semibold text-sm text-slate-900 dark:text-white break-words">
                    {err.message}
                  </p>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    {err.component && `Component: ${err.component}`} {err.route && `• Route: ${err.route}`} • Env: {err.environment}
                  </p>
                </div>

                <div className="flex items-center gap-2 flex-shrink-0">
                  {err.stack && (
                    <button
                      type="button"
                      onClick={() => setExpandedId(expandedId === err.id ? null : err.id)}
                      className="px-2.5 py-1.5 rounded-lg text-xs font-medium bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200"
                    >
                      {expandedId === err.id ? 'Hide Stack' : 'Stack'}
                    </button>
                  )}
                  {err.status === 'open' && (
                    <button
                      type="button"
                      onClick={() => handleResolve(err.id)}
                      className="px-3 py-1.5 rounded-lg text-xs font-semibold bg-emerald-600 hover:bg-emerald-700 text-white"
                    >
                      Resolve
                    </button>
                  )}
                </div>
              </div>
              {expandedId === err.id && err.stack && (
                <pre className="mt-3 p-3 rounded-lg bg-slate-900 text-slate-100 text-xs overflow-x-auto whitespace-pre-wrap">
                  {err.stack}
                </pre>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

/** Admin Feature Flags kill-switch panel to disable buggy features immediately without redeploying. */
export function FeatureFlagsPanel() {
  const { flags, toggleFeatureFlag, resetFeatureFlags } = useFeatureFlags();
  const toast = useToast();

  return (
    <div className="bg-white dark:bg-slate-900 rounded-2xl p-6 border border-slate-200 dark:border-slate-800 shadow-lg space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h3 className="text-xl font-bold text-slate-900 dark:text-white flex items-center gap-2">
            <Sliders className="w-6 h-6 text-indigo-500" />
            Feature Flags (Instant Kill-Switches)
          </h3>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
            Turn off problematic features immediately across the UI and backend routes without redeploying.
          </p>
        </div>
        <button
          type="button"
          onClick={() => {
            resetFeatureFlags();
            toast.info('All feature flags reset to defaults.');
          }}
          className="px-4 py-2 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 text-xs font-semibold hover:bg-slate-50 dark:hover:bg-slate-800 flex items-center gap-1.5 self-start"
        >
          <RotateCcw className="w-3.5 h-3.5" />
          Reset All Defaults
        </button>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {Object.values(flags).map((flag) => (
          <div
            key={flag.key}
            className={`p-4 rounded-xl border transition-all flex items-start justify-between gap-4 ${
              flag.enabled
                ? 'bg-slate-50/70 dark:bg-slate-800/50 border-slate-200 dark:border-slate-700'
                : 'bg-red-50/50 dark:bg-red-950/20 border-red-200 dark:border-red-900/50'
            }`}
          >
            <div className="space-y-1">
              <div className="flex items-center gap-2">
                <h4 className="font-bold text-sm text-slate-900 dark:text-white">{flag.name}</h4>
                <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase ${
                  flag.riskLevel === 'high'
                    ? 'bg-red-100 text-red-700 dark:bg-red-900/40 dark:text-red-300'
                    : flag.riskLevel === 'medium'
                      ? 'bg-amber-100 text-amber-700 dark:bg-amber-900/40 dark:text-amber-300'
                      : 'bg-blue-100 text-blue-700 dark:bg-blue-900/40 dark:text-blue-300'
                }`}>
                  {flag.riskLevel} risk
                </span>
              </div>
              <p className="text-xs text-slate-600 dark:text-slate-400">{flag.description}</p>
              <p className="text-[11px] font-mono text-slate-400">{flag.key}</p>
            </div>

            <button
              type="button"
              onClick={() => {
                const nextState = !flag.enabled;
                toggleFeatureFlag(flag.key, nextState);
                if (nextState) {
                  toast.success(`Enabled "${flag.name}"`);
                } else {
                  toast.warning(`Turned off "${flag.name}"`);
                }
              }}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1.5 flex-shrink-0 transition-colors ${
                flag.enabled
                  ? 'bg-emerald-600 hover:bg-emerald-700 text-white'
                  : 'bg-slate-300 dark:bg-slate-700 text-slate-800 dark:text-slate-200 hover:bg-slate-400'
              }`}
            >
              <Power className="w-3.5 h-3.5" />
              {flag.enabled ? 'ON' : 'OFF'}
            </button>
          </div>
        ))}
      </div>
    </div>
  );
}

/** Live server health-check probe shown on Admin Dashboard. */
export function ServerHealthCard() {
  const [health, setHealth] = useState({ state: 'checking', data: null });

  const checkHealth = async () => {
    setHealth((prev) => ({ ...prev, state: 'checking' }));
    try {
      const res = await fetch(`${API_BASE_URL}/health`);
      const data = await res.json();
      setHealth({ state: res.ok ? 'healthy' : 'degraded', data });
    } catch {
      setHealth({ state: 'offline', data: null });
    }
  };

  useEffect(() => {
    checkHealth();
  }, []);

  return (
    <div className="bg-white dark:bg-slate-900 rounded-xl p-5 border border-slate-200 dark:border-slate-800 shadow-lg flex flex-col sm:flex-row sm:items-center justify-between gap-4">
      <div className="flex items-center gap-3">
        <div className={`p-3 rounded-xl ${
          health.state === 'healthy'
            ? 'bg-emerald-100 dark:bg-emerald-900/30 text-emerald-600 dark:text-emerald-400'
            : health.state === 'degraded'
              ? 'bg-amber-100 dark:bg-amber-900/30 text-amber-600 dark:text-amber-400'
              : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400'
        }`}>
          <Server className="w-6 h-6" />
        </div>
        <div>
          <div className="flex items-center gap-2">
            <h4 className="font-bold text-slate-900 dark:text-white text-sm">
              Backend Health & Auto-Restart Probe
            </h4>
            <span className="px-2 py-0.5 rounded-full text-[11px] font-bold uppercase bg-indigo-100 text-indigo-700 dark:bg-indigo-900/40 dark:text-indigo-300">
              {APP_ENV}
            </span>
          </div>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            {health.state === 'healthy'
              ? `Healthy • DB: ${health.data?.database} • Heap: ${health.data?.memory?.heapUsedMb} MB • Uptime: ${health.data?.uptimeSeconds}s`
              : health.state === 'degraded'
                ? 'Backend reports degraded status (503) — supervisor restart triggered'
                : health.state === 'checking'
                  ? 'Checking /api/health endpoint...'
                  : 'Backend API not reachable locally (frontend running in offline/demo mode)'}
          </p>
        </div>
      </div>

      <button
        type="button"
        onClick={checkHealth}
        className="px-3.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 flex items-center gap-1.5 self-start sm:self-center"
      >
        <Activity className="w-3.5 h-3.5" />
        Check /api/health
      </button>
    </div>
  );
}
