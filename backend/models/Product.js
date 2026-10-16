const mongoose = require('mongoose');

/**
 * Product Schema
 * Purpose: Central inventory item model tracking stock levels, pricing, category, supplier, SKU, and barcode.
 * Serves as the core reference entity for both Purchase and Sale transactions.
 */
const productSchema = new mongoose.Schema(
  {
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
      unique: true,
      uppercase: true,
      trim: true,
      index: true,
    },
    barcode: {
      type: String,
      unique: true,
      sparse: true, // Allows multiple null/undefined values while guaranteeing uniqueness for scanned barcodes
      trim: true,
      index: true,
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
    },
    sellingPrice: {
      type: Number,
      required: [true, 'Selling price is required'],
      min: [0, 'Selling price cannot be negative'],
    },
    stockQuantity: {
      type: Number,
      required: [true, 'Stock quantity is required'],
      min: [0, 'Stock quantity cannot be negative'],
      default: 0,
      index: true,
    },
    minimumStock: {
      type: Number,
      required: [true, 'Minimum stock threshold is required'],
      min: [0, 'Minimum stock threshold cannot be negative'],
      default: 5,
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
  },
  {
    timestamps: true, // Automatically manages createdAt and updatedAt fields
  }
);

// Compound text index for efficient catalog search by productName, description, and sku
productSchema.index({ productName: 'text', description: 'text', sku: 'text' });

const Product = mongoose.models.Product || mongoose.model('Product', productSchema);
module.exports = Product;
