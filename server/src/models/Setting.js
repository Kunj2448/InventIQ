const mongoose = require('mongoose');

/**
 * Setting Schema
 * Purpose: Singleton document storing global business profile, invoice formatting, system preferences, and security policies.
 * Localized for Indian Market (INR ₹, GSTIN, IST Timezone).
 */
const settingSchema = new mongoose.Schema(
  {
    companyId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Company',
      required: [true, 'companyId is required'],
      unique: true,
      immutable: true,
    },
    // Business Profile
    businessName: {
      type: String,
      trim: true,
      default: 'Shree Electronics & Mobile Accessories',
    },
    businessLogo: {
      type: String,
      trim: true,
      default: '',
    },
    ownerName: {
      type: String,
      trim: true,
      default: 'Kunj Vaghani',
    },
    email: {
      type: String,
      trim: true,
      default: 'contact@shreeelectronics.in',
    },
    phone: {
      type: String,
      trim: true,
      default: '+91 98765 43210',
    },
    gstNumber: {
      type: String,
      trim: true,
      default: '24ABCDE1234F1Z5',
    },
    address: {
      type: String,
      trim: true,
      default: 'G-12, Titanium City Center, Ring Road',
    },
    city: {
      type: String,
      trim: true,
      default: 'Surat',
    },
    state: {
      type: String,
      trim: true,
      default: 'Gujarat',
    },
    country: {
      type: String,
      trim: true,
      default: 'India',
    },
    postalCode: {
      type: String,
      trim: true,
      default: '395002',
    },
    currency: {
      type: String,
      trim: true,
      default: 'INR',
    },
    currencySymbol: {
      type: String,
      trim: true,
      default: '₹',
    },
    timeZone: {
      type: String,
      trim: true,
      default: 'Asia/Kolkata',
    },

    // Invoice Settings
    invoicePrefix: {
      type: String,
      trim: true,
      default: 'INV-2026-',
    },
    startingInvoiceNumber: {
      type: Number,
      default: 1001,
    },
    purchasePrefix: {
      type: String,
      trim: true,
      default: 'PUR-2026-',
    },
    invoiceFooter: {
      type: String,
      trim: true,
      default: 'Thank you for shopping at Shree Electronics! Goods once sold carry manufacturer warranty.',
    },
    showLogoOnInvoice: {
      type: Boolean,
      default: true,
    },

    // System Preferences
    dateFormat: {
      type: String,
      enum: ['YYYY-MM-DD', 'DD/MM/YYYY', 'MM/DD/YYYY'],
      default: 'DD/MM/YYYY',
    },
    timeFormat: {
      type: String,
      enum: ['12h', '24h'],
      default: '12h',
    },
    language: {
      type: String,
      default: 'en',
    },
    theme: {
      type: String,
      enum: ['light', 'dark', 'system'],
      default: 'light',
    },
    pageSize: {
      type: Number,
      default: 10,
    },

    // Security Policies
    sessionTimeoutMinutes: {
      type: Number,
      default: 60,
    },
    minPasswordLength: {
      type: Number,
      default: 8,
    },
    maxLoginAttempts: {
      type: Number,
      default: 5,
    },
  },
  {
    timestamps: true,
  }
);

const Setting = mongoose.models.Setting || mongoose.model('Setting', settingSchema);
module.exports = Setting;
