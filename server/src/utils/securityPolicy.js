const Setting = require('../models/Setting');

const DEFAULT_POLICIES = {
  minPasswordLength: 8,
  maxLoginAttempts: 5,
  sessionTimeoutMinutes: 60,
};

/**
 * Load active security policies from Setting collection with safe defaults.
 */
async function getSecurityPolicies() {
  try {
    const settings = await Setting.findOne().select('minPasswordLength maxLoginAttempts sessionTimeoutMinutes').lean();
    if (!settings) return { ...DEFAULT_POLICIES };

    return {
      minPasswordLength:
        Number.isFinite(settings.minPasswordLength) && settings.minPasswordLength >= 6
          ? settings.minPasswordLength
          : DEFAULT_POLICIES.minPasswordLength,
      maxLoginAttempts:
        Number.isFinite(settings.maxLoginAttempts) && settings.maxLoginAttempts >= 1
          ? settings.maxLoginAttempts
          : DEFAULT_POLICIES.maxLoginAttempts,
      sessionTimeoutMinutes:
        Number.isFinite(settings.sessionTimeoutMinutes) && settings.sessionTimeoutMinutes >= 5
          ? settings.sessionTimeoutMinutes
          : DEFAULT_POLICIES.sessionTimeoutMinutes,
    };
  } catch {
    return { ...DEFAULT_POLICIES };
  }
}

module.exports = {
  DEFAULT_POLICIES,
  getSecurityPolicies,
};
