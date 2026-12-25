import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { getScopedEnvKey } from '../utils/env';

const API_BASE_URL = import.meta.env.VITE_API_URL || 'http://localhost:5000/api';
const STORAGE_KEY = getScopedEnvKey('taskflow-feature-flags');

export const DEFAULT_FEATURE_FLAGS = {
  aiReportRefinement: {
    key: 'aiReportRefinement',
    name: 'AI Report Refinement & Comms',
    description: 'Teacher Communications Hub and AI report refinement tools',
    enabled: true,
    riskLevel: 'medium',
  },
  aiSubstituteAgent: {
    key: 'aiSubstituteAgent',
    name: 'AI Substitute & Emergency Timetable',
    description: 'AI substitute matching and emergency timetable broadcast',
    enabled: true,
    riskLevel: 'high',
  },
  autoScheduleGenerator: {
    key: 'autoScheduleGenerator',
    name: 'Auto-Schedule Generator',
    description: 'Algorithmic timetable generation & conflict resolver',
    enabled: true,
    riskLevel: 'high',
  },
  studentClassJoin: {
    key: 'studentClassJoin',
    name: 'Student Class Join',
    description: 'Allows students to browse and join classes by code',
    enabled: true,
    riskLevel: 'medium',
  },
  noticeComments: {
    key: 'noticeComments',
    name: 'Notice Comments',
    description: 'Allows users to comment on notices',
    enabled: true,
    riskLevel: 'low',
  },
  teacherCommunity: {
    key: 'teacherCommunity',
    name: 'Teacher Community Group',
    description: 'Teacher discussions and events feed',
    enabled: true,
    riskLevel: 'low',
  },
  analyticsCharts: {
    key: 'analyticsCharts',
    name: 'Analytics Dashboards',
    description: 'Visual grade and attendance charts',
    enabled: true,
    riskLevel: 'low',
  },
  twoFactorAuth: {
    key: 'twoFactorAuth',
    name: 'Two-Factor Authentication (2FA)',
    description: 'TOTP second-factor challenge & setup controls',
    enabled: true,
    riskLevel: 'high',
  },
};

function buildInitialFlags() {
  const envDisabled = new Set(
    String(import.meta.env.VITE_DISABLED_FEATURE_FLAGS || '')
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean)
  );

  let savedOverrides = {};
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    savedOverrides = raw ? JSON.parse(raw) : {};
  } catch {
    savedOverrides = {};
  }

  const next = {};
  for (const [key, def] of Object.entries(DEFAULT_FEATURE_FLAGS)) {
    const override = savedOverrides[key];
    next[key] = {
      ...def,
      enabled:
        typeof override?.enabled === 'boolean'
          ? override.enabled
          : envDisabled.has(key)
            ? false
            : def.enabled,
      updatedAt: override?.updatedAt || new Date().toISOString(),
    };
  }
  return next;
}

const FeatureFlagContext = createContext(null);

export function FeatureFlagProvider({ children }) {
  const [flags, setFlags] = useState(buildInitialFlags);

  // Best-effort sync with backend /api/feature-flags on startup
  useEffect(() => {
    let active = true;
    fetch(`${API_BASE_URL}/feature-flags`)
      .then((r) => (r.ok ? r.json() : null))
      .then((payload) => {
        if (!active || !payload?.data) return;
        setFlags((prev) => ({ ...prev, ...payload.data }));
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  const persistFlags = useCallback((nextFlags) => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(nextFlags));
    } catch {
      // Ignore storage errors
    }
  }, []);

  const isFeatureEnabled = useCallback(
    (key) => {
      if (!flags[key]) return true;
      return Boolean(flags[key].enabled);
    },
    [flags]
  );

  const toggleFeatureFlag = useCallback(
    (key, enabled) => {
      setFlags((prev) => {
        if (!prev[key]) return prev;
        const next = {
          ...prev,
          [key]: {
            ...prev[key],
            enabled: Boolean(enabled),
            updatedAt: new Date().toISOString(),
          },
        };
        persistFlags(next);
        return next;
      });

      const token = localStorage.getItem('taskflow-token');
      if (token) {
        fetch(`${API_BASE_URL}/feature-flags/${key}`, {
          method: 'PUT',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({ enabled: Boolean(enabled) }),
        }).catch(() => {});
      }
    },
    [persistFlags]
  );

  const resetFeatureFlags = useCallback(() => {
    localStorage.removeItem(STORAGE_KEY);
    const fresh = buildInitialFlags();
    setFlags(fresh);
  }, []);

  const value = useMemo(
    () => ({ flags, isFeatureEnabled, toggleFeatureFlag, resetFeatureFlags }),
    [flags, isFeatureEnabled, toggleFeatureFlag, resetFeatureFlags]
  );

  return <FeatureFlagContext.Provider value={value}>{children}</FeatureFlagContext.Provider>;
}

export function useFeatureFlags() {
  const ctx = useContext(FeatureFlagContext);
  if (!ctx) {
    throw new Error('useFeatureFlags must be used within a FeatureFlagProvider');
  }
  return ctx;
}
