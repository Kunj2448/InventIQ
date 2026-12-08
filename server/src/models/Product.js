const mongoose = require('mongoose');

const finiteNonNegative = {
  validator: (v) => typeof v === 'number' && Number.isFinite(v) && v >= 0,
  message: 'Value must be a finite non-negative number',
};

/**
 * Product Schema
 * Purpose: Central inventory item model tracking stock levels, pricing, category, supplier, SKU, and barcode.
 * Serves as the core reference entity for both Purchase and Sale transactions.
 */
const productSchema = new mongoose.Schema(
  {
    companyId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Company',
      required: [true, 'companyId is required'],
      immutable: true,
    },
    productName: {
      type: String,
      required: [true, 'Product name is required'],
      trim: true,
      minlength: [2, 'Product name must be at least 2 characters long'],
      maxlength: [120, 'Product name cannot exceed 120 characters'],
      index: true,
    },
    sku: {
      type: String,
      required: [true, 'SKU is required'],
      uppercase: true,
      trim: true,
    },
    barcode: {
      type: String,
      trim: true,
      default: '',
    },
    category: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Category',
      required: [true, 'Product category is required'],
      index: true,
    },
    supplier: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Supplier',
      required: [true, 'Product supplier is required'],
      index: true,
    },
    purchasePrice: {
      type: Number,
      required: [true, 'Purchase price is required'],
      min: [0, 'Purchase price cannot be negative'],
      validate: finiteNonNegative,
    },
    sellingPrice: {
      type: Number,
      required: [true, 'Selling price is required'],
      min: [0, 'Selling price cannot be negative'],
      validate: finiteNonNegative,
    },
    stockQuantity: {
      type: Number,
      required: [true, 'Stock quantity is required'],
      min: [0, 'Stock quantity cannot be negative'],
      default: 0,
      index: true,
      validate: finiteNonNegative,
    },
    minimumStock: {
      type: Number,
      required: [true, 'Minimum stock threshold is required'],
      min: [0, 'Minimum stock threshold cannot be negative'],
      default: 5,
      validate: finiteNonNegative,
    },
    unit: {
      type: String,
      enum: {
        values: ['pcs', 'kg', 'g', 'ltr', 'ml', 'box', 'pack', 'unit', 'meter', 'other'],
        message: 'Invalid stock unit',
      },
      default: 'pcs',
      trim: true,
      lowercase: true,
    },
    image: {
      type: String,
      trim: true,
      default: '',
    },
    description: {
      type: String,
      trim: true,
      maxlength: [500, 'Description cannot exceed 500 characters'],
      default: '',
    },
    isActive: {
      type: Boolean,
      default: true,
      index: true,
    },
    status: {
      type: String,
      enum: ['active', 'archived'],
      default: 'active',
      index: true,
    },
    archivedAt: {
      type: Date,
      default: null,
    },
    archivedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
  },
  {
    timestamps: true,
  }
);

// Keep status and isActive synchronized
productSchema.pre('save', function () {
  if (this.isModified('status')) {
    this.isActive = this.status === 'active';
  } else if (this.isModified('isActive')) {
    this.status = this.isActive ? 'active' : 'archived';
  }
});

// Company-scoped unique SKU and partial unique barcode indexes
productSchema.index({ companyId: 1, sku: 1 }, { unique: true });
productSchema.index(
  { companyId: 1, barcode: 1 },
  {
    unique: true,
    partialFilterExpression: { barcode: { $type: 'string', $gt: '' } },
  }
);
// Compound text index for efficient catalog search
productSchema.index({ companyId: 1, productName: 'text', description: 'text', sku: 'text' });
// Compound indexes for filtered catalog tabs & sorting
productSchema.index({ companyId: 1, status: 1, category: 1, stockQuantity: 1 });
productSchema.index({ companyId: 1, isActive: 1, status: 1, stockQuantity: 1 });
productSchema.index({ companyId: 1, updatedAt: -1 });

const Product = mongoose.models.Product || mongoose.model('Product', productSchema);
module.exports = Product;
