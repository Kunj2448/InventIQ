const mongoose = require('mongoose');
const PlatformAuditLog = require('./PlatformAuditLog');

/**
 * ActivityLog Schema
 * Purpose: Centralized append-only audit trail recording company actions, transactions, security events, and configuration updates.
 */
const activityLogSchema = new mongoose.Schema(
  {
    companyId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Company',
      default: null,
      immutable: true,
    },
    user: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: [true, 'Activity log must reference a user'],
      immutable: true,
      index: true,
    },
    action: {
      type: String,
      required: [true, 'Action identifier is required'],
      trim: true,
      immutable: true,
      index: true,
    },
    module: {
      type: String,
      required: [true, 'Module name is required'],
      trim: true,
      immutable: true,
      index: true,
    },
    description: {
      type: String,
      required: [true, 'Action description is required'],
      trim: true,
      immutable: true,
    },
    metadata: {
      type: mongoose.Schema.Types.Mixed,
      default: {},
      immutable: true,
    },
    ipAddress: {
      type: String,
      trim: true,
      default: '',
      immutable: true,
    },
  },
  {
    timestamps: true,
  }
);

activityLogSchema.index({ companyId: 1, createdAt: -1 });
activityLogSchema.index({ companyId: 1, module: 1, createdAt: -1 });
activityLogSchema.index({ companyId: 1, user: 1, createdAt: -1 });
activityLogSchema.index({ user: 1, createdAt: -1 });

activityLogSchema.pre('validate', function sanitizeActivityMetadata() {
  if (this.metadata && typeof this.metadata === 'object') {
    this.metadata = PlatformAuditLog.sanitizeAuditValue(this.metadata);
  }
});

activityLogSchema.pre('save', function enforceAppendOnlySave() {
  if (!this.isNew) {
    throw new Error('ActivityLog entries are append-only and cannot be modified.');
  }
});

const rejectActivityMutation = function () {
  throw new Error('ActivityLog entries are append-only and cannot be modified or deleted.');
};
activityLogSchema.pre('updateOne', rejectActivityMutation);
activityLogSchema.pre('updateMany', rejectActivityMutation);
activityLogSchema.pre('findOneAndUpdate', rejectActivityMutation);
activityLogSchema.pre('deleteOne', rejectActivityMutation);
activityLogSchema.pre('deleteMany', function rejectOrAllowTestReset() {
  if (process.env.NODE_ENV === 'test' && Object.keys(this.getFilter() || {}).length === 0) {
    return;
  }
  throw new Error('ActivityLog entries are append-only and cannot be modified or deleted.');
});
activityLogSchema.pre('findOneAndDelete', rejectActivityMutation);
activityLogSchema.pre('replaceOne', rejectActivityMutation);
activityLogSchema.pre('findOneAndReplace', rejectActivityMutation);

const ActivityLog = mongoose.models.ActivityLog || mongoose.model('ActivityLog', activityLogSchema);
module.exports = ActivityLog;
