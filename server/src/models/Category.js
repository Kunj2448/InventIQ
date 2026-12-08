const mongoose = require('mongoose');

/**
 * Category Schema
 * Purpose: Group products into logical classifications (e.g., Electronics, Beverages, Groceries).
 * Facilitates product filtering, stock categorization, and business analytics.
 */
const categorySchema = new mongoose.Schema(
  {
    companyId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Company',
      required: [true, 'companyId is required'],
      immutable: true,
    },
    categoryName: {
      type: String,
      required: [true, 'Category name is required'],
      trim: true,
      minlength: [2, 'Category name must be at least 2 characters long'],
      maxlength: [50, 'Category name cannot exceed 50 characters'],
    },
    description: {
      type: String,
      trim: true,
      maxlength: [250, 'Description cannot exceed 250 characters'],
      default: '',
    },
    isActive: {
      type: Boolean,
      default: true,
    },
  },
  {
    timestamps: true, // Automatically manages createdAt and updatedAt fields
  }
);

categorySchema.index({ companyId: 1, categoryName: 1 }, { unique: true });
categorySchema.index({ companyId: 1, isActive: 1, categoryName: 1 });

const Category = mongoose.models.Category || mongoose.model('Category', categorySchema);
module.exports = Category;
