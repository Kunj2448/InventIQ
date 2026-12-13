const mongoose = require('mongoose');
const { DEFAULT_STAFF_PERMISSIONS, validatePermissionsList } = require('../utils/permissions');

const platformSettingSchema = new mongoose.Schema(
  {
    singletonKey: {
      type: String,
      default: 'platform',
      unique: true,
      immutable: true,
    },
    platformName: {
      type: String,
      default: 'InventIQ',
      trim: true,
      maxlength: 100,
    },
    allowCompanyRegistration: {
      type: Boolean,
      default: true,
    },
    allowStaffRegistration: {
      type: Boolean,
      default: true,
    },
    requireEmailVerification: {
      type: Boolean,
      default: true,
    },
    requireSuperAdminMfa: {
      type: Boolean,
      default: true,
    },
    defaultStaffPermissions: {
      type: [String],
      default: () => [...DEFAULT_STAFF_PERMISSIONS],
      validate: {
        validator: (perms) => {
          validatePermissionsList(perms);
          return true;
        },
        message: 'Invalid permission key in defaultStaffPermissions.',
      },
    },
    connectionRequestExpiryHours: {
      type: Number,
      default: 72,
      min: 1,
      max: 720,
    },
    maintenanceMode: {
      type: Boolean,
      default: false,
    },
    maintenanceMessage: {
      type: String,
      trim: true,
      maxlength: 300,
      default: 'InventIQ is undergoing scheduled maintenance. Business operations are temporarily paused.',
    },
    minPasswordLength: {
      type: Number,
      default: 8,
      min: 8,
      max: 64,
    },
    maxLoginAttempts: {
      type: Number,
      default: 5,
      min: 1,
      max: 20,
    },
    sessionTimeoutMinutes: {
      type: Number,
      default: 60,
      min: 5,
      max: 1440,
    },
    updatedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
  },
  {
    timestamps: true,
  }
);

module.exports = mongoose.model('PlatformSetting', platformSettingSchema);
