const mongoose = require('mongoose');

/**
 * Server-Side Revocable Session Schema
 * Stores only SHA-256 hashes of refresh tokens; raw refresh tokens are never persisted.
 */
const sessionSchema = new mongoose.Schema(
  {
    user: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    refreshTokenHash: {
      type: String,
      required: true,
      unique: true,
    },
    expiresAt: {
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

const Session = mongoose.models.Session || mongoose.model('Session', sessionSchema);
module.exports = Session;
