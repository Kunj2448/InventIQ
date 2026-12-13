const mongoose = require('mongoose');

/**
 * IdempotencyRecord Schema
 * Prevents duplicate sale/purchase transactions from retries, double-clicks, or timeouts.
 */
const idempotencyRecordSchema = new mongoose.Schema(
  {
    user: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    companyId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Company',
      default: null,
      immutable: true,
    },
    scopeKey: {
      type: String,
      required: true,
      default: 'global',
      trim: true,
      maxlength: 80,
      immutable: true,
    },
    scope: {
      type: String,
      enum: [
        'sale_create',
        'purchase_create',
        'sale_payment',
        'purchase_payment',
        'company_create',
        'connection_request',
      ],
      required: true,
    },
    key: {
      type: String,
      required: true,
      trim: true,
      maxlength: 128,
    },
    requestHash: {
      type: String,
      required: true,
    },
    status: {
      type: String,
      enum: ['in_progress', 'completed'],
      default: 'in_progress',
    },
    statusCode: {
      type: Number,
      default: 201,
    },
    responseBody: {
      type: mongoose.Schema.Types.Mixed,
      default: null,
    },
    expiresAt: {
      type: Date,
      default: () => new Date(Date.now() + 24 * 60 * 60 * 1000),
    },
  },
  {
    timestamps: true,
  }
);

idempotencyRecordSchema.pre('validate', function deriveScopeKey() {
  if (this.companyId) {
    this.scopeKey = `company:${String(this.companyId)}`;
  } else if (!this.scopeKey) {
    this.scopeKey = 'global';
  }
});

idempotencyRecordSchema.index({ scopeKey: 1, user: 1, scope: 1, key: 1 }, { unique: true });
idempotencyRecordSchema.index({ companyId: 1, expiresAt: 1 });
idempotencyRecordSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

const IdempotencyRecord =
  mongoose.models.IdempotencyRecord || mongoose.model('IdempotencyRecord', idempotencyRecordSchema);
module.exports = IdempotencyRecord;
