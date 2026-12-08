const mongoose = require('mongoose');

/**
 * Sale Item Sub-document Schema
 * Preserves transaction-time product, pricing, and standard-cost snapshots.
 */
const saleItemSchema = new mongoose.Schema(
  {
    product: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Product',
      required: [true, 'Sale item must reference a product'],
    },
    productNameSnapshot: {
      type: String,
      trim: true,
      default: '',
    },
    skuSnapshot: {
      type: String,
      trim: true,
      uppercase: true,
      default: '',
    },
    unitSnapshot: {
      type: String,
      trim: true,
      lowercase: true,
      default: '',
    },
    quantity: {
      type: Number,
      required: [true, 'Quantity is required'],
      min: [1, 'Quantity must be at least 1'],
    },
    sellingPrice: {
      type: Number,
      required: [true, 'Selling price is required'],
      min: [0, 'Selling price cannot be negative'],
    },
    costPrice: {
      type: Number,
      min: [0, 'Cost price cannot be negative'],
      default: null,
    },
    costStatus: {
      type: String,
      enum: ['verified', 'unavailable'],
      default: 'verified',
    },
    subtotal: {
      type: Number,
      required: [true, 'Subtotal is required'],
      min: [0, 'Subtotal cannot be negative'],
    },
    cogs: {
      type: Number,
      min: [0, 'COGS cannot be negative'],
      default: null,
    },
    grossProfit: {
      type: Number,
      default: null,
    },
  },
  { _id: false }
);

/**
 * Sale Schema
 * Purpose: Record outbound customer point-of-sale transactions conducted by Staff or Admin.
 */
const saleSchema = new mongoose.Schema(
  {
    companyId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Company',
      required: [true, 'companyId is required'],
      immutable: true,
    },
    invoiceNumber: {
      type: String,
      required: [true, 'Invoice number is required'],
      uppercase: true,
      trim: true,
    },
    soldBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: [true, 'Staff or Admin user who completed the sale is required'],
      index: true,
    },
    saleDate: {
      type: Date,
      default: Date.now,
      index: true,
    },
    customerName: {
      type: String,
      trim: true,
      maxlength: [120, 'Customer name cannot exceed 120 characters'],
      default: '',
    },
    customerPhone: {
      type: String,
      trim: true,
      maxlength: [30, 'Customer phone cannot exceed 30 characters'],
      default: '',
    },
    items: {
      type: [saleItemSchema],
      validate: [
        (val) => Array.isArray(val) && val.length > 0,
        'Sale transaction must contain at least one item',
      ],
    },
    grossAmount: {
      type: Number,
      min: [0, 'Gross amount cannot be negative'],
      default: 0,
    },
    discountAmount: {
      type: Number,
      min: [0, 'Discount amount cannot be negative'],
      default: 0,
    },
    taxAmount: {
      type: Number,
      min: [0, 'Tax amount cannot be negative'],
      default: 0,
    },
    totalAmount: {
      type: Number,
      required: [true, 'Total sale amount is required'],
      min: [0, 'Total amount cannot be negative'],
    },
    totalCogs: {
      type: Number,
      min: [0, 'Total COGS cannot be negative'],
      default: null,
    },
    totalGrossProfit: {
      type: Number,
      default: null,
    },
    hasUnverifiedCost: {
      type: Boolean,
      default: false,
    },
    paymentMethod: {
      type: String,
      enum: {
        values: ['cash', 'card', 'upi', 'bank_transfer', 'other'],
        message: 'Payment method must be cash, card, upi, bank_transfer, or other',
      },
      default: 'cash',
      lowercase: true,
      index: true,
    },
    paymentStatus: {
      type: String,
      enum: {
        values: ['paid', 'pending', 'partial'],
        message: 'Payment status must be paid, pending, or partial',
      },
      default: 'paid',
      lowercase: true,
      index: true,
    },
    paidAmount: {
      type: Number,
      min: [0, 'Paid amount cannot be negative'],
      default: undefined,
    },
    cashTendered: {
      type: Number,
      min: [0, 'Cash tendered cannot be negative'],
      default: null,
    },
    changeDue: {
      type: Number,
      min: [0, 'Change due cannot be negative'],
      default: 0,
    },
    paymentHistory: [
      {
        amount: { type: Number, required: true, min: 0 },
        paymentMethod: {
          type: String,
          enum: ['cash', 'card', 'upi', 'bank_transfer', 'other'],
          default: 'cash',
        },
        paidAt: { type: Date, default: Date.now },
        recordedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
        note: { type: String, trim: true, default: '' },
      },
    ],
    status: {
      type: String,
      enum: ['completed', 'cancelled'],
      default: 'completed',
      index: true,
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
    cancellationReason: {
      type: String,
      trim: true,
      maxlength: [300, 'Cancellation reason cannot exceed 300 characters'],
      default: '',
    },
    notes: {
      type: String,
      trim: true,
      default: '',
    },
  },
  {
    timestamps: true,
  }
);

saleSchema.index({ companyId: 1, invoiceNumber: 1 }, { unique: true });
saleSchema.index({ companyId: 1, status: 1, saleDate: -1 });
saleSchema.index({ companyId: 1, soldBy: 1, saleDate: -1 });
saleSchema.index({ companyId: 1, soldBy: 1, status: 1, saleDate: -1 });

const Sale = mongoose.models.Sale || mongoose.model('Sale', saleSchema);
module.exports = Sale;
