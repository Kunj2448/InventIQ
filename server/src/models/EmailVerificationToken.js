const crypto = require('crypto');
const mongoose = require('mongoose');

const emailVerificationTokenSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      immutable: true,
    },
    tokenHash: {
      type: String,
      required: true,
    },
    purpose: {
      type: String,
      enum: ['email_verification'],
      default: 'email_verification',
      immutable: true,
    },
    expiresAt: {
      type: Date,
      required: true,
    },
    consumedAt: {
      type: Date,
      default: null,
    },
  },
  {
    timestamps: { createdAt: true, updatedAt: false },
  }
);

emailVerificationTokenSchema.index({ tokenHash: 1 }, { unique: true });
emailVerificationTokenSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });
emailVerificationTokenSchema.index({ userId: 1, purpose: 1, consumedAt: 1 });

emailVerificationTokenSchema.statics.generateRawToken = function generateRawToken() {
  return crypto.randomBytes(32).toString('hex');
};

emailVerificationTokenSchema.statics.hashToken = function hashToken(rawToken) {
  return crypto.createHash('sha256').update(String(rawToken || '').trim()).digest('hex');
};

const EmailVerificationToken =
  mongoose.models.EmailVerificationToken ||
  mongoose.model('EmailVerificationToken', emailVerificationTokenSchema);

module.exports = EmailVerificationToken;
