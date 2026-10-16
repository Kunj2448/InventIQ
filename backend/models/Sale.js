const mongoose = require('mongoose');

/**
 * Sale Item Sub-document Schema
 * Embedded directly within Sale document to maintain point-in-time pricing and transactional audit capability.
 */
const saleItemSchema = new mongoose.Schema(
  {
    product: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Product',
      required: [true, 'Sale item must reference a product'],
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
    subtotal: {
      type: Number,
      required: [true, 'Subtotal is required'],
      min: [0, 'Subtotal cannot be negative'],
    },
  },
  { _id: false }
);

/**
 * Sale Schema
 * Purpose: Record outbound customer point-of-sale transactions conducted by Staff or Admin.
 * Contains embedded items array, invoice number, seller reference, date, payment method, payment status, and total amount.
 */
const saleSchema = new mongoose.Schema(
  {
    invoiceNumber: {
      type: String,
      required: [true, 'Invoice number is required'],
      unique: true,
      uppercase: true,
      trim: true,
      index: true,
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
    items: {
      type: [saleItemSchema],
      validate: [
        (val) => Array.isArray(val) && val.length > 0,
        'Sale transaction must contain at least one item',
      ],
    },
    totalAmount: {
      type: Number,
      required: [true, 'Total sale amount is required'],
      min: [0, 'Total amount cannot be negative'],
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

const Sale = mongoose.models.Sale || mongoose.model('Sale', saleSchema);
module.exports = Sale;
