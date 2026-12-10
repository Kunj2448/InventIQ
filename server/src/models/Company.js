const crypto = require('crypto');
const mongoose = require('mongoose');

const COMPANY_STATUSES = ['pending', 'active', 'suspended', 'archived'];
const ONBOARDING_STATUSES = ['in_progress', 'completed'];

function generatePublicCompanyId() {
  return `CMP-${crypto.randomBytes(6).toString('hex').toUpperCase()}`;
}

const companySchema = new mongoose.Schema(
  {
    publicCompanyId: {
      type: String,
      required: [true, 'Public company identifier is required'],
      unique: true,
      trim: true,
      uppercase: true,
      default: generatePublicCompanyId,
    },
    companyName: {
      type: String,
      required: [true, 'Company name is required'],
      trim: true,
      minlength: [2, 'Company name must be at least 2 characters'],
      maxlength: [120, 'Company name cannot exceed 120 characters'],
    },
    legalBusinessName: {
      type: String,
      trim: true,
      maxlength: [160, 'Legal business name cannot exceed 160 characters'],
      default: '',
    },
    businessCategory: {
      type: String,
      trim: true,
      maxlength: [80, 'Business category cannot exceed 80 characters'],
      default: 'Retail',
    },
    businessEmail: {
      type: String,
      trim: true,
      lowercase: true,
      default: '',
    },
    businessPhone: {
      type: String,
      trim: true,
      maxlength: [30, 'Business phone cannot exceed 30 characters'],
      default: '',
    },
    address: {
      street: { type: String, trim: true, default: '' },
      city: { type: String, trim: true, default: '' },
      state: { type: String, trim: true, default: '' },
      country: { type: String, trim: true, default: 'India' },
      postalCode: { type: String, trim: true, default: '' },
    },
    gstNumber: {
      type: String,
      trim: true,
      uppercase: true,
      default: '',
    },
    logo: {
      url: { type: String, trim: true, default: '' },
      updatedAt: { type: Date, default: null },
    },
    ownerUserId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: [true, 'Company owner reference is required'],
      immutable: true,
      index: true,
    },
    status: {
      type: String,
      enum: COMPANY_STATUSES,
      default: 'active',
      index: true,
    },
    onboardingStatus: {
      type: String,
      enum: ONBOARDING_STATUSES,
      default: 'completed',
    },
    suspendedAt: {
      type: Date,
      default: null,
    },
    suspendedReason: {
      type: String,
      trim: true,
      maxlength: 300,
      default: '',
    },
    suspendedReasonCategory: {
      type: String,
      enum: [
        'security_investigation',
        'policy_violation',
        'suspicious_activity',
        'administrative_restriction',
        'company_requested',
        'other',
        '',
      ],
      default: '',
    },
    internalSuspensionNote: {
      type: String,
      trim: true,
      maxlength: 500,
      default: '',
    },
    suspendedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    reactivatedAt: {
      type: Date,
      default: null,
    },
    reactivatedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    reactivationReason: {
      type: String,
      trim: true,
      maxlength: 300,
      default: '',
    },
    authVersion: {
      type: Number,
      default: 1,
      min: 1,
    },
    lastActivityAt: {
      type: Date,
      default: null,
    },
    archivedAt: {
      type: Date,
      default: null,
    },
  },
  {
    timestamps: true,
  }
);

companySchema.pre('findOneAndUpdate', async function () {
  const update = this.getUpdate() || {};
  const setFields = update.$set || {};
  if (Object.prototype.hasOwnProperty.call(update, 'ownerUserId') || Object.prototype.hasOwnProperty.call(setFields, 'ownerUserId')) {
    throw new Error('Company ownerUserId is immutable through ordinary update operations.');
  }
  const nextStatus = setFields.status ?? update.status;
  if (nextStatus) {
    const existing = await this.model.findOne(this.getFilter() || {}).select('status').lean();
    if (existing && existing.status === 'archived' && nextStatus !== 'archived') {
      throw new Error(`Invalid Company status transition: ${existing.status} -> ${nextStatus}`);
    }
  }
});

companySchema.index({ status: 1, createdAt: -1 });
companySchema.index({ ownerUserId: 1, status: 1 });

const Company = mongoose.models.Company || mongoose.model('Company', companySchema);
module.exports = Company;
module.exports.COMPANY_STATUSES = COMPANY_STATUSES;
module.exports.generatePublicCompanyId = generatePublicCompanyId;
