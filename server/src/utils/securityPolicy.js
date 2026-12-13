const PlatformSetting = require('../models/PlatformSetting');

const DEFAULT_POLICIES = {
  minPasswordLength: 8,
  maxLoginAttempts: 5,
  sessionTimeoutMinutes: 60,
};

/**
 * Load active global security policies from PlatformSetting collection with safe defaults.
 * Never reads tenant-level company Setting documents so companies cannot alter global auth policies.
 */
async function getSecurityPolicies() {
  try {
    const settings = await PlatformSetting.findOne({ singletonKey: 'platform' })
      .select('minPasswordLength maxLoginAttempts sessionTimeoutMinutes')
      .lean();
    if (!settings) return { ...DEFAULT_POLICIES };

    return {
      minPasswordLength:
        Number.isFinite(settings.minPasswordLength) && settings.minPasswordLength >= 8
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
