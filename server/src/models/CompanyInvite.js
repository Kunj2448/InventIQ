const crypto = require('crypto');
const mongoose = require('mongoose');

const INVITE_STATUSES = ['active', 'rotated', 'revoked', 'expired'];
const BASE32_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

/**
 * Normalize human-entered connection code by removing hyphens/whitespace and uppercasing.
 */
function normalizeConnectionCode(rawCode) {
  return String(rawCode || '')
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '');
}

/**
 * Generate a cryptographically random, non-sequential connection code with >= 80 bits of entropy.
 * Uses 16 Base32 characters (16 * 5 = 80 bits) prefixed with IQ-.
 */
function generateConnectionCode() {
  const bytes = crypto.randomBytes(16);
  let chars = '';
  for (let i = 0; i < 16; i++) {
    chars += BASE32_ALPHABET[bytes[i] % BASE32_ALPHABET.length];
  }
  return `IQ-${chars.slice(0, 4)}-${chars.slice(4, 8)}-${chars.slice(8, 12)}-${chars.slice(12, 16)}`;
}

function hashConnectionCode(rawCode) {
  const normalized = normalizeConnectionCode(rawCode);
  return crypto.createHash('sha256').update(normalized).digest('hex');
}

function buildCodeHint(rawCode) {
  const normalized = normalizeConnectionCode(rawCode);
  if (normalized.length < 6) return 'IQ-****';
  return `IQ-****-****-****-${normalized.slice(-4)}`;
}

const companyInviteSchema = new mongoose.Schema(
  {
    companyId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Company',
      required: [true, 'companyId is required'],
      immutable: true,
    },
    codeDigest: {
      type: String,
      required: [true, 'Connection code digest is required'],
    },
    codeHint: {
      type: String,
      trim: true,
      default: '',
    },
    status: {
      type: String,
      enum: INVITE_STATUSES,
      default: 'active',
      index: true,
    },
    version: {
      type: Number,
      default: 1,
      min: 1,
    },
    createdBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    expiresAt: {
      type: Date,
      default: null,
    },
    rotatedAt: {
      type: Date,
      default: null,
    },
    revokedAt: {
      type: Date,
      default: null,
    },
  },
  {
    timestamps: true,
  }
);

companyInviteSchema.index({ codeDigest: 1 }, { unique: true });

// Enforce at most ONE active connection code per company
companyInviteSchema.index(
  { companyId: 1 },
  { unique: true, partialFilterExpression: { status: 'active' } }
);

companyInviteSchema.index({ companyId: 1, status: 1, createdAt: -1 });

const CompanyInvite = mongoose.models.CompanyInvite || mongoose.model('CompanyInvite', companyInviteSchema);
module.exports = CompanyInvite;
module.exports.INVITE_STATUSES = INVITE_STATUSES;
module.exports.normalizeConnectionCode = normalizeConnectionCode;
module.exports.generateConnectionCode = generateConnectionCode;
module.exports.hashConnectionCode = hashConnectionCode;
module.exports.buildCodeHint = buildCodeHint;
