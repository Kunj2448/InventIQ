const mongoose = require('mongoose');

/**
 * Notification Schema
 * Purpose: Store real-time system notifications, inventory alerts, and transaction milestones.
 */
const notificationSchema = new mongoose.Schema(
  {
    companyId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Company',
      default: null,
      immutable: true,
    },
    scope: {
      type: String,
      enum: ['platform', 'account', 'membership', 'company'],
      default: 'company',
      immutable: true,
    },
    targetPath: {
      type: String,
      trim: true,
      default: null,
    },
    requiredPermission: {
      type: String,
      trim: true,
      default: null,
    },
    eventId: {
      type: String,
      trim: true,
      default: null,
    },
    recipientUserId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
      immutable: true,
    },
    readByUserIds: {
      type: [mongoose.Schema.Types.ObjectId],
      ref: 'User',
      default: [],
    },
    title: {
      type: String,
      required: [true, 'Notification title is required'],
      trim: true,
    },
    message: {
      type: String,
      required: [true, 'Notification message is required'],
      trim: true,
    },
    type: {
      type: String,
      enum: ['success', 'warning', 'error', 'info'],
      default: 'info',
      lowercase: true,
    },
    priority: {
      type: String,
      enum: ['low', 'medium', 'high'],
      default: 'medium',
      lowercase: true,
    },
    module: {
      type: String,
      enum: [
        'products',
        'categories',
        'suppliers',
        'purchases',
        'sales',
        'staff',
        'settings',
        'auth',
        'connection',
        'company',
        'platform',
      ],
      default: 'products',
      lowercase: true,
    },
    isRead: {
      type: Boolean,
      default: false,
      index: true,
    },
    dedupKey: {
      type: String,
      default: null,
    },
    createdBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
  },
  {
    timestamps: true,
  }
);

notificationSchema.pre('validate', function validateNotificationScope() {
  if ((this.scope === 'company' || this.scope === 'membership') && !this.companyId) {
    throw new Error('companyId is required for company-scoped or membership-scoped notifications.');
  }
  if (this.scope === 'account' && !this.recipientUserId) {
    throw new Error('recipientUserId is required for account-scoped notifications.');
  }
});

notificationSchema.index({ companyId: 1, isRead: 1, module: 1, createdAt: -1 });
notificationSchema.index({ companyId: 1, module: 1, createdAt: -1 });
notificationSchema.index({ recipientUserId: 1, isRead: 1, createdAt: -1 });
notificationSchema.index({ scope: 1, isRead: 1, createdAt: -1 });
notificationSchema.index(
  { companyId: 1, scope: 1, dedupKey: 1 },
  { unique: true, partialFilterExpression: { dedupKey: { $type: 'string' } } }
);

const Notification = mongoose.models.Notification || mongoose.model('Notification', notificationSchema);
module.exports = Notification;
