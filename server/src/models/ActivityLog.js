const mongoose = require('mongoose');

/**
 * ActivityLog Schema
 * Purpose: Centralized audit trail recording all user actions, transactions, security events, and configuration updates.
 */
const activityLogSchema = new mongoose.Schema(
  {
    user: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: [true, 'Activity log must reference a user'],
      index: true,
    },
    action: {
      type: String,
      required: [true, 'Action identifier is required'],
      trim: true,
      index: true,
    },
    module: {
      type: String,
      required: [true, 'Module name is required'],
      trim: true,
      index: true,
    },
    description: {
      type: String,
      required: [true, 'Action description is required'],
      trim: true,
    },
    ipAddress: {
      type: String,
      trim: true,
      default: '',
    },
  },
  {
    timestamps: true,
  }
);

activityLogSchema.index({ createdAt: -1 });
activityLogSchema.index({ module: 1, createdAt: -1 });
activityLogSchema.index({ user: 1, createdAt: -1 });

const ActivityLog = mongoose.models.ActivityLog || mongoose.model('ActivityLog', activityLogSchema);
module.exports = ActivityLog;
