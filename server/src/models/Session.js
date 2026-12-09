const mongoose = require('mongoose');

/**
 * Server-Side Revocable Session Schema
 * Stores only SHA-256 hashes of refresh tokens; raw refresh tokens are never persisted.
 * Supports atomic rotation with a brief concurrent-tab grace window and absolute maxExpiresAt.
 */
const sessionSchema = new mongoose.Schema(
  {
    user: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    activeCompanyId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Company',
      default: null,
      index: true,
    },
    activeMembershipId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Membership',
      default: null,
    },
    platformRoleSnapshot: {
      type: String,
      enum: ['super_admin', 'user'],
      default: 'user',
    },
    mfaVerified: {
      type: Boolean,
      default: false,
    },
    mfaVerifiedAt: {
      type: Date,
      default: null,
    },
    authenticationLevel: {
      type: String,
      enum: ['standard', 'restricted_mfa', 'mfa_verified', 'recovery_verified'],
      default: 'standard',
    },
    challengeExpiresAt: {
      type: Date,
      default: null,
    },
    securityVersion: {
      type: Number,
      default: 1,
    },
    tokenFamilyId: {
      type: String,
      default: null,
      index: true,
    },
    refreshTokenHash: {
      type: String,
      required: true,
      unique: true,
    },
    previousRefreshTokenHash: {
      type: String,
      default: null,
      index: { sparse: true },
    },
    previousTokenExpiresAt: {
      type: Date,
      default: null,
    },
    expiresAt: {
      type: Date,
      required: true,
    },
    maxExpiresAt: {
      type: Date,
      required: true,
    },
    revokedAt: {
      type: Date,
      default: null,
      index: true,
    },
    revokedReason: {
      type: String,
      default: null,
    },
    userAgent: {
      type: String,
      default: '',
      maxlength: 256,
    },
    ip: {
      type: String,
      default: '',
      maxlength: 64,
    },
    lastUsedAt: {
      type: Date,
      default: Date.now,
    },
  },
  {
    timestamps: true,
  }
);

// MongoDB TTL index automatically purges expired sessions
sessionSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });
sessionSchema.index({ user: 1, revokedAt: 1 });
sessionSchema.index({ activeCompanyId: 1, revokedAt: 1 });

sessionSchema.methods.toJSON = function () {
  const obj = this.toObject();
  delete obj.refreshTokenHash;
  delete obj.previousRefreshTokenHash;
  return obj;
};

const Session = mongoose.models.Session || mongoose.model('Session', sessionSchema);
module.exports = Session;
