const mongoose = require('mongoose');

/**
 * Purchase Item Sub-document Schema
 * Represents an individual line item inside a Purchase order document.
 */
const purchaseItemSchema = new mongoose.Schema(
  {
    product: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Product',
      required: [true, 'Purchase item must reference a product'],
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
    purchasePrice: {
      type: Number,
      required: [true, 'Purchase price is required'],
      min: [0, 'Purchase price cannot be negative'],
    },
    subtotal: {
      type: Number,
      required: [true, 'Subtotal is required'],
      min: [0, 'Subtotal cannot be negative'],
    },
  },
  { _id: false }
);

/**
 * Purchase Schema
 * Purpose: Record incoming inventory procurement transactions from suppliers initiated by Admin users.
 */
const purchaseSchema = new mongoose.Schema(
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
    supplierInvoiceNumber: {
      type: String,
      trim: true,
      maxlength: [80, 'Supplier invoice reference cannot exceed 80 characters'],
      default: '',
    },
    supplier: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Supplier',
      required: [true, 'Supplier reference is required'],
      index: true,
    },
    purchasedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: [true, 'User who created/received purchase is required'],
      index: true,
    },
    purchaseDate: {
      type: Date,
      default: Date.now,
      index: true,
    },
    items: {
      type: [purchaseItemSchema],
      validate: [
        (val) => Array.isArray(val) && val.length > 0,
        'Purchase order must contain at least one item',
      ],
    },
    discountAmount: {
      type: Number,
      min: [0, 'Discount cannot be negative'],
      default: 0,
    },
    taxAmount: {
      type: Number,
      min: [0, 'Tax cannot be negative'],
      default: 0,
    },
    totalAmount: {
      type: Number,
      required: [true, 'Total purchase amount is required'],
      min: [0, 'Total amount cannot be negative'],
    },
    paymentMethod: {
      type: String,
      enum: {
        values: ['cash', 'card', 'upi', 'bank_transfer', 'other'],
        message: 'Payment method must be cash, card, upi, bank_transfer, or other',
      },
      default: 'bank_transfer',
      lowercase: true,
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
    paymentHistory: [
      {
        amount: { type: Number, required: true, min: 0 },
        paymentMethod: {
          type: String,
          enum: ['cash', 'card', 'upi', 'bank_transfer', 'other'],
          default: 'bank_transfer',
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

purchaseSchema.index({ companyId: 1, invoiceNumber: 1 }, { unique: true });
purchaseSchema.index({ companyId: 1, status: 1, purchaseDate: -1 });
purchaseSchema.index({ companyId: 1, supplier: 1, status: 1, purchaseDate: -1 });

const Purchase = mongoose.models.Purchase || mongoose.model('Purchase', purchaseSchema);
module.exports = Purchase;
