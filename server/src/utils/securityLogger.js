const ActivityLog = require('../models/ActivityLog');
const PlatformAuditLog = require('../models/PlatformAuditLog');

/**
 * Record recursively sanitized security-relevant events in ActivityLog.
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
    const safeMetadata = PlatformAuditLog.sanitizeAuditValue(metadata || {});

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
