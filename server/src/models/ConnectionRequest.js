const mongoose = require('mongoose');

const REQUEST_STATUSES = ['pending', 'approved', 'rejected', 'cancelled', 'expired'];

const VALID_REQUEST_TRANSITIONS = Object.freeze({
  pending: ['approved', 'rejected', 'cancelled', 'expired'],
  approved: [],
  rejected: [],
  cancelled: [],
  expired: [],
});

function canTransitionRequestStatus(fromStatus, toStatus) {
  const allowed = VALID_REQUEST_TRANSITIONS[fromStatus] || [];
  return allowed.includes(toStatus);
}

const connectionRequestSchema = new mongoose.Schema(
  {
    companyId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Company',
      required: [true, 'companyId is required'],
      immutable: true,
      index: true,
    },
    companyNameSnapshot: {
      type: String,
      trim: true,
      default: '',
    },
    publicCompanyIdSnapshot: {
      type: String,
      trim: true,
      default: '',
    },
    requesterUserId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: [true, 'requesterUserId is required'],
      immutable: true,
    },
    companyInviteId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'CompanyInvite',
      required: [true, 'companyInviteId is required'],
    },
    inviteVersion: {
      type: Number,
      default: 1,
      min: 1,
    },
    status: {
      type: String,
      enum: {
        values: REQUEST_STATUSES,
        message: 'Connection request status must be pending, approved, rejected, cancelled, or expired',
      },
      default: 'pending',
      index: true,
    },
    message: {
      type: String,
      trim: true,
      maxlength: 300,
      default: '',
    },
    requestedAt: {
      type: Date,
      default: Date.now,
    },
    expiresAt: {
      type: Date,
      required: true,
    },
    processedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    processedAt: {
      type: Date,
      default: null,
    },
    rejectionReason: {
      type: String,
      trim: true,
      maxlength: 300,
      default: '',
    },
    cancelledAt: {
      type: Date,
      default: null,
    },
    cancelledBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    approvedMembershipId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Membership',
      default: null,
    },
  },
  {
    timestamps: true,
  }
);

connectionRequestSchema.pre('findOneAndUpdate', async function () {
  const update = this.getUpdate() || {};
  const setFields = update.$set || {};
  const filter = this.getFilter() || {};
  const nextStatus = setFields.status ?? update.status;

  if (nextStatus) {
    if (filter.status && !canTransitionRequestStatus(filter.status, nextStatus)) {
      throw new Error(`Invalid ConnectionRequest status transition: ${filter.status} -> ${nextStatus}`);
    }
    const existing = await this.model.findOne(filter).select('status').lean();
    if (existing && existing.status !== nextStatus && !canTransitionRequestStatus(existing.status, nextStatus)) {
      throw new Error(`Invalid ConnectionRequest status transition: ${existing.status} -> ${nextStatus}`);
    }
  }
});

// Enforce at most ONE active pending connection request per Staff account initially
connectionRequestSchema.index(
  { requesterUserId: 1 },
  {
    name: 'uniq_pending_request_per_user',
    unique: true,
    partialFilterExpression: { status: 'pending' },
  }
);

// Prevent duplicate pending requests for the same user and company while preserving historical terminal rows
connectionRequestSchema.index(
  { companyId: 1, requesterUserId: 1 },
  { unique: true, partialFilterExpression: { status: 'pending' } }
);

connectionRequestSchema.index({ companyId: 1, status: 1, createdAt: -1 });
connectionRequestSchema.index({ requesterUserId: 1, status: 1, createdAt: -1 });
connectionRequestSchema.index({ companyInviteId: 1, status: 1 });

const ConnectionRequest =
  mongoose.models.ConnectionRequest || mongoose.model('ConnectionRequest', connectionRequestSchema);
module.exports = ConnectionRequest;
module.exports.REQUEST_STATUSES = REQUEST_STATUSES;
module.exports.VALID_REQUEST_TRANSITIONS = VALID_REQUEST_TRANSITIONS;
module.exports.canTransitionRequestStatus = canTransitionRequestStatus;
