const mongoose = require('mongoose');
const PlatformAuditLog = require('./PlatformAuditLog');

const MEMBERSHIP_EVENT_TYPES = [
  'membership_approved',
  'designation_updated',
  'permissions_updated',
  'membership_suspended',
  'membership_reactivated',
  'membership_removed',
  'staff_departed',
  'membership_rejoined',
];

const membershipHistorySchema = new mongoose.Schema(
  {
    companyId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Company',
      required: [true, 'companyId is required'],
      immutable: true,
    },
    membershipId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Membership',
      required: [true, 'membershipId is required'],
      immutable: true,
    },
    targetUserId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: [true, 'targetUserId is required'],
      immutable: true,
    },
    actorUserId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: [true, 'actorUserId is required'],
      immutable: true,
    },
    actorNameSnapshot: {
      type: String,
      trim: true,
      maxlength: 120,
      default: '',
      immutable: true,
    },
    actorEmailSnapshot: {
      type: String,
      trim: true,
      maxlength: 160,
      default: '',
      immutable: true,
    },
    eventType: {
      type: String,
      enum: {
        values: MEMBERSHIP_EVENT_TYPES,
        message: 'Invalid membership history event type',
      },
      required: true,
      immutable: true,
    },
    previousStatus: {
      type: String,
      default: '',
      immutable: true,
    },
    newStatus: {
      type: String,
      default: '',
      immutable: true,
    },
    previousPermissions: {
      type: [String],
      default: [],
      immutable: true,
    },
    newPermissions: {
      type: [String],
      default: [],
      immutable: true,
    },
    previousDesignation: {
      type: String,
      default: '',
      immutable: true,
    },
    newDesignation: {
      type: String,
      default: '',
      immutable: true,
    },
    previousDepartment: {
      type: String,
      default: '',
      immutable: true,
    },
    newDepartment: {
      type: String,
      default: '',
      immutable: true,
    },
    reason: {
      type: String,
      trim: true,
      maxlength: 300,
      default: '',
      immutable: true,
    },
    metadata: {
      type: mongoose.Schema.Types.Mixed,
      default: null,
      immutable: true,
    },
  },
  {
    timestamps: true,
  }
);

membershipHistorySchema.pre('validate', function sanitizeHistoryMetadata() {
  if (this.metadata && typeof this.metadata === 'object') {
    this.metadata = PlatformAuditLog.sanitizeAuditValue(this.metadata);
  }
  if (this.reason) {
    this.reason = String(this.reason).trim().slice(0, 300);
  }
});

const blockImmutableMutation = function () {
  throw new Error('MembershipHistory records are append-only and cannot be modified or deleted.');
};
membershipHistorySchema.pre('updateOne', blockImmutableMutation);
membershipHistorySchema.pre('updateMany', blockImmutableMutation);
membershipHistorySchema.pre('findOneAndUpdate', blockImmutableMutation);
membershipHistorySchema.pre('deleteOne', blockImmutableMutation);
membershipHistorySchema.pre('deleteMany', blockImmutableMutation);
membershipHistorySchema.pre('findOneAndDelete', blockImmutableMutation);

membershipHistorySchema.index({ companyId: 1, membershipId: 1, createdAt: -1 });
membershipHistorySchema.index({ companyId: 1, createdAt: -1 });

const MembershipHistory =
  mongoose.models.MembershipHistory || mongoose.model('MembershipHistory', membershipHistorySchema);

module.exports = MembershipHistory;
module.exports.MEMBERSHIP_EVENT_TYPES = MEMBERSHIP_EVENT_TYPES;
