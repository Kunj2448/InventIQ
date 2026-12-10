const mongoose = require('mongoose');

const SENSITIVE_KEY_PATTERN =
  /password|secret|token|cookie|authorization|apikey|api_key|credential|mongouri|mfa|recovery|codedigest|connectioncode|connectionid|resettoken|verificationtoken|csrf|sessionhash/i;
const URI_CREDENTIAL_PATTERN = /(mongodb(?:\+srv)?:\/\/)([^:\s/@]+):([^@\s/]+)@/gi;

function sanitizeAuditValue(value, depth = 0) {
  if (depth > 6) {
    return '[TRUNCATED]';
  }
  if (value === null || value === undefined) {
    return value;
  }
  if (typeof value === 'string') {
    return value.replace(URI_CREDENTIAL_PATTERN, '$1[REDACTED]:[REDACTED]@');
  }
  if (Array.isArray(value)) {
    return value.map((item) => sanitizeAuditValue(item, depth + 1));
  }
  if (typeof value === 'object' && !(value instanceof Date) && !mongoose.Types.ObjectId.isValid(value)) {
    const sanitized = {};
    for (const [key, val] of Object.entries(value)) {
      if (SENSITIVE_KEY_PATTERN.test(key)) {
        sanitized[key] = '[REDACTED]';
      } else {
        sanitized[key] = sanitizeAuditValue(val, depth + 1);
      }
    }
    return sanitized;
  }
  return value;
}

const platformAuditLogSchema = new mongoose.Schema(
  {
    actorUserId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      immutable: true,
      index: true,
    },
    actorRole: {
      type: String,
      enum: ['super_admin', 'company_admin', 'staff', 'system'],
      required: true,
      immutable: true,
    },
    action: {
      type: String,
      required: true,
      trim: true,
      maxlength: 100,
      immutable: true,
    },
    targetType: {
      type: String,
      enum: [
        'platform',
        'company',
        'user',
        'membership',
        'invite',
        'connection_request',
        'setting',
        'security',
      ],
      required: true,
      immutable: true,
    },
    targetId: {
      type: String,
      trim: true,
      maxlength: 120,
      default: null,
      immutable: true,
    },
    companyId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Company',
      default: null,
      immutable: true,
    },
    status: {
      type: String,
      enum: ['success', 'failure', 'denied'],
      default: 'success',
      immutable: true,
    },
    ipAddress: {
      type: String,
      trim: true,
      maxlength: 64,
      default: null,
      immutable: true,
    },
    userAgent: {
      type: String,
      trim: true,
      maxlength: 256,
      default: null,
      immutable: true,
    },
    metadata: {
      type: mongoose.Schema.Types.Mixed,
      default: {},
      immutable: true,
    },
    createdAt: {
      type: Date,
      default: Date.now,
      immutable: true,
    },
  },
  {
    timestamps: false,
    versionKey: false,
  }
);

platformAuditLogSchema.index({ createdAt: -1 });
platformAuditLogSchema.index({ companyId: 1, createdAt: -1 });
platformAuditLogSchema.index({ actorUserId: 1, createdAt: -1 });
platformAuditLogSchema.index({ action: 1, createdAt: -1 });

platformAuditLogSchema.pre('validate', function sanitizeMetadata() {
  if (this.metadata && typeof this.metadata === 'object') {
    this.metadata = sanitizeAuditValue(this.metadata);
  }
});

platformAuditLogSchema.pre('save', function enforceAppendOnlySave() {
  if (!this.isNew) {
    throw new Error('PlatformAuditLog records are append-only and cannot be modified.');
  }
});

const IMMUTABLE_OPERATIONS = [
  'updateOne',
  'findOneAndUpdate',
  'updateMany',
  'deleteOne',
  'findOneAndDelete',
  'deleteMany',
  'replaceOne',
  'findOneAndReplace',
];

for (const hook of IMMUTABLE_OPERATIONS) {
  platformAuditLogSchema.pre(hook, function rejectMutation() {
    if (
      hook === 'deleteMany' &&
      process.env.NODE_ENV === 'test' &&
      Object.keys(this.getFilter() || {}).length === 0
    ) {
      return;
    }
    throw new Error('PlatformAuditLog records are append-only and cannot be modified or deleted.');
  });
}

const PlatformAuditLog = mongoose.model('PlatformAuditLog', platformAuditLogSchema);
PlatformAuditLog.sanitizeAuditValue = sanitizeAuditValue;

module.exports = PlatformAuditLog;
