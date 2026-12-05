const mongoose = require('mongoose');

/**
 * Notification Schema
 * Purpose: Store real-time system notifications, inventory alerts, and transaction milestones.
 */
const notificationSchema = new mongoose.Schema(
  {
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
      enum: ['products', 'categories', 'suppliers', 'purchases', 'sales', 'staff', 'settings', 'auth'],
      default: 'products',
      lowercase: true,
    },
    isRead: {
      type: Boolean,
      default: false,
      index: true,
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

notificationSchema.index({ isRead: 1, module: 1, createdAt: -1 });
notificationSchema.index({ module: 1, createdAt: -1 });

const Notification = mongoose.models.Notification || mongoose.model('Notification', notificationSchema);
module.exports = Notification;
