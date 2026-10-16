const mongoose = require('mongoose');

/**
 * Purchase Item Sub-document Schema
 * Represents an individual line item inside a Purchase order document.
 * Embedded directly within Purchase document for transactional integrity.
 */
const purchaseItemSchema = new mongoose.Schema(
  {
    product: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Product',
      required: [true, 'Purchase item must reference a product'],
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
 * Contains embedded items array, invoice number, purchaser reference, date, payment status, and total amount.
 */
const purchaseSchema = new mongoose.Schema(
  {
    invoiceNumber: {
      type: String,
      required: [true, 'Invoice number is required'],
      unique: true,
      uppercase: true,
      trim: true,
      index: true,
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
    totalAmount: {
      type: Number,
      required: [true, 'Total purchase amount is required'],
      min: [0, 'Total amount cannot be negative'],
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
    notes: {
      type: String,
      trim: true,
      default: '',
    },
  },
  {
    timestamps: true, // Automatically manages createdAt and updatedAt fields
  }
);

const Purchase = mongoose.models.Purchase || mongoose.model('Purchase', purchaseSchema);
module.exports = Purchase;
