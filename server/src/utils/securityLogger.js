const ActivityLog = require('../models/ActivityLog');

/**
 * Record sanitized security-relevant events in ActivityLog.
 * Never logs passwords, raw tokens, cookies, or authorization headers.
 */
async function logSecurityEvent({
  actor = null,
  companyId = null,
  action,
  moduleName = 'auth',
  description,
  targetId = null,
  metadata = {},
  session = null,
}) {
  try {
    const safeMetadata = { ...metadata };
    for (const sensitiveKey of [
      'password',
      'newPassword',
      'currentPassword',
      'token',
      'refreshToken',
      'accessToken',
      'verificationToken',
      'mfaSecret',
      'recoveryCode',
      'connectionCode',
      'cookie',
      'authorization',
    ]) {
      if (sensitiveKey in safeMetadata) {
        delete safeMetadata[sensitiveKey];
      }
    }

    const doc = {
      companyId: companyId || null,
      user: actor?._id || actor || null,
      userName: actor?.fullName || safeMetadata.email || 'System',
      userRole: actor?.role || safeMetadata.role || 'system',
      action,
      module: moduleName,
      description: String(description || action).slice(0, 500),
      targetId: targetId || actor?._id || null,
      metadata: safeMetadata,
    };

    if (session) {
      await ActivityLog.create([doc], { session });
    } else {
      await ActivityLog.create(doc);
    }
  } catch (err) {
    if (process.env.NODE_ENV !== 'test') {
      console.error('[SecurityLogger] Failed to write security event:', err.message);
    }
  }
}

module.exports = {
  logSecurityEvent,
};
