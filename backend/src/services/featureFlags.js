const DEFAULT_FLAGS = {
  aiReportRefinement: {
    key: 'aiReportRefinement',
    name: 'AI Report Refinement',
    description: 'AI refinement inside Teacher Communications Hub',
    enabled: true,
    riskLevel: 'medium',
  },
  aiSubstituteAgent: {
    key: 'aiSubstituteAgent',
    name: 'AI Substitute & Emergency Timetable',
    description: 'AI substitute analysis and emergency schedule broadcasting',
    enabled: true,
    riskLevel: 'high',
  },
  autoScheduleGenerator: {
    key: 'autoScheduleGenerator',
    name: 'Auto-Schedule Generator',
    description: 'Algorithmic timetable generation and conflict detection',
    enabled: true,
    riskLevel: 'high',
  },
  studentClassJoin: {
    key: 'studentClassJoin',
    name: 'Student Class Join',
    description: 'Allows students to enroll in classes via join code',
    enabled: true,
    riskLevel: 'medium',
  },
  noticeComments: {
    key: 'noticeComments',
    name: 'Notice Comments',
    description: 'Allows commenting on school notices',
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
    description: 'Visual grade/attendance charts and class analytics',
    enabled: true,
    riskLevel: 'low',
  },
  twoFactorAuth: {
    key: 'twoFactorAuth',
    name: 'Two-Factor Authentication (2FA)',
    description: 'TOTP second-factor challenge and setup controls',
    enabled: true,
    riskLevel: 'high',
  },
};

function buildInitialFlags() {
  const disabledFromEnv = new Set(
    String(process.env.DISABLED_FEATURE_FLAGS || '')
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean)
  );

  const flags = {};
  for (const [key, def] of Object.entries(DEFAULT_FLAGS)) {
    flags[key] = {
      ...def,
      enabled: disabledFromEnv.has(key) ? false : def.enabled,
      updatedAt: new Date().toISOString(),
    };
  }
  return flags;
}

let flagState = buildInitialFlags();

function getFeatureFlags() {
  return flagState;
}

function isFeatureEnabled(key) {
  if (!flagState[key]) return true;
  return Boolean(flagState[key].enabled);
}

function setFeatureFlag(key, enabled, updatedBy = 'admin') {
  if (!flagState[key]) return null;
  flagState[key] = {
    ...flagState[key],
    enabled: Boolean(enabled),
    updatedBy,
    updatedAt: new Date().toISOString(),
  };
  return flagState[key];
}

function resetFeatureFlags() {
  flagState = buildInitialFlags();
  return flagState;
}

/** Express middleware that immediately blocks a route (503) if its feature flag is turned off. */
function requireFeatureFlag(flagKey) {
  return (req, res, next) => {
    if (!isFeatureEnabled(flagKey)) {
      return res.status(503).json({
        success: false,
        code: 'FEATURE_DISABLED',
        message: `Feature "${flagKey}" is temporarily turned off by administrator.`,
      });
    }
    return next();
  };
}

module.exports = {
  DEFAULT_FLAGS,
  getFeatureFlags,
  isFeatureEnabled,
  setFeatureFlag,
  resetFeatureFlags,
  requireFeatureFlag,
};
