const mongoose = require('mongoose');
const { validatePermissionsList } = require('../utils/permissions');

const COMPANY_ROLES = ['company_admin', 'staff'];
const MEMBERSHIP_STATUSES = ['active', 'suspended', 'revoked'];

const membershipSchema = new mongoose.Schema(
  {
    companyId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Company',
      required: [true, 'companyId is required'],
      immutable: true,
    },
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: [true, 'userId is required'],
      immutable: true,
    },
    companyRole: {
      type: String,
      enum: {
        values: COMPANY_ROLES,
        message: 'companyRole must be company_admin or staff',
      },
      required: true,
    },
    employeeId: {
      type: String,
      trim: true,
      uppercase: true,
      default: '',
    },
    designation: {
      type: String,
      trim: true,
      maxlength: 80,
      default: '',
    },
    department: {
      type: String,
      trim: true,
      maxlength: 80,
      default: '',
    },
    permissions: {
      type: [String],
      default: [],
      validate: {
        validator: (perms) => {
          validatePermissionsList(perms);
          return true;
        },
        message: 'Invalid membership permission specified.',
      },
    },
    status: {
      type: String,
      enum: {
        values: MEMBERSHIP_STATUSES,
        message: 'Membership status must be active, suspended, or revoked',
      },
      default: 'active',
      index: true,
    },
    joinedAt: {
      type: Date,
      default: Date.now,
    },
    approvedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    suspendedAt: {
      type: Date,
      default: null,
    },
    suspendedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    suspensionReason: {
      type: String,
      trim: true,
      maxlength: 300,
      default: '',
    },
    revokedAt: {
      type: Date,
      default: null,
    },
    removedAt: {
      type: Date,
      default: null,
    },
    removedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    removalReason: {
      type: String,
      trim: true,
      maxlength: 300,
      default: '',
    },
    removalType: {
      type: String,
      enum: ['', 'admin_removed', 'voluntary_departure'],
      default: '',
    },
    statusReason: {
      type: String,
      trim: true,
      maxlength: 300,
      default: '',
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

membershipSchema.pre('save', function () {
  this.permissions = validatePermissionsList(this.permissions);
});

membershipSchema.pre('findOneAndUpdate', function () {
  const update = this.getUpdate() || {};
  const setFields = update.$set || {};
  if (
    Object.prototype.hasOwnProperty.call(update, 'companyId') ||
    Object.prototype.hasOwnProperty.call(setFields, 'companyId') ||
    Object.prototype.hasOwnProperty.call(update, 'userId') ||
    Object.prototype.hasOwnProperty.call(setFields, 'userId')
  ) {
    throw new Error('Membership companyId and userId are immutable.');
  }
  const perms = setFields.permissions ?? update.permissions;
  if (perms !== undefined) {
    const validated = validatePermissionsList(perms);
    if (setFields.permissions !== undefined) setFields.permissions = validated;
    else update.permissions = validated;
  }
});

// Unique relationship per user-company pair (preserves historical revoked/suspended rows for rejoin updates)
membershipSchema.index({ companyId: 1, userId: 1 }, { unique: true });

// Enforce at most ONE active company membership per user initially (easily relaxed later if multi-company switching is enabled)
membershipSchema.index(
  { userId: 1 },
  { unique: true, partialFilterExpression: { status: 'active' } }
);

// Company-scoped employeeId uniqueness when non-empty
membershipSchema.index(
  { companyId: 1, employeeId: 1 },
  { unique: true, partialFilterExpression: { employeeId: { $gt: '' } } }
);

membershipSchema.index({ companyId: 1, status: 1, companyRole: 1 });
membershipSchema.index({ companyId: 1, designation: 1 });
membershipSchema.index({ companyId: 1, joinedAt: -1 });

const Membership = mongoose.models.Membership || mongoose.model('Membership', membershipSchema);
module.exports = Membership;
module.exports.COMPANY_ROLES = COMPANY_ROLES;
module.exports.MEMBERSHIP_STATUSES = MEMBERSHIP_STATUSES;
