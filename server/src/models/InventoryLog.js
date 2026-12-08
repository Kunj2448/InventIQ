const mongoose = require('mongoose');

const MOVEMENT_TYPES = [
  'purchase_in',
  'sale_out',
  'purchase_adjustment',
  'sale_adjustment',
  'purchase_cancellation',
  'sale_cancellation',
  'opening_stock',
  'manual_adjustment',
  // Legacy enum values kept for backward compatibility
  'purchase',
  'sale',
  'adjustment',
  'return',
];

/**
 * Append-Only Inventory Ledger Schema
 * Records every stock movement inside the same MongoDB transaction as the stock mutation.
 */
const inventoryLogSchema = new mongoose.Schema(
  {
    companyId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Company',
      required: [true, 'companyId is required'],
      immutable: true,
    },
    product: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Product',
      required: [true, 'Log entry must reference a product'],
      index: true,
    },
    productNameSnapshot: {
      type: String,
      required: [true, 'Product name snapshot is required'],
      trim: true,
    },
    skuSnapshot: {
      type: String,
      required: [true, 'SKU snapshot is required'],
      trim: true,
      uppercase: true,
    },
    type: {
      type: String,
      enum: MOVEMENT_TYPES,
      required: [true, 'Movement type is required'],
      index: true,
    },
    quantityChange: {
      type: Number,
      required: [true, 'Signed quantity change is required'],
    },
    previousStock: {
      type: Number,
      required: [true, 'Previous stock level is required'],
      min: 0,
    },
    newStock: {
      type: Number,
      required: [true, 'New stock level is required'],
      min: 0,
    },
    referenceType: {
      type: String,
      enum: ['Purchase', 'Sale', 'Product', 'OpeningBalance', 'Manual'],
      required: [true, 'Reference type is required'],
    },
    referenceId: {
      type: String,
      trim: true,
      default: '',
    },
    referenceObjectId: {
      type: mongoose.Schema.Types.ObjectId,
      default: null,
      index: true,
    },
    operationId: {
      type: String,
      required: [true, 'Operation identifier is required'],
      trim: true,
    },
    reason: {
      type: String,
      trim: true,
      default: '',
    },
    performedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: [true, 'User performing stock adjustment is required'],
    },
  },
  {
    timestamps: true,
  }
);

inventoryLogSchema.index({ companyId: 1, product: 1, createdAt: -1 });
inventoryLogSchema.index({ companyId: 1, type: 1, createdAt: -1 });
inventoryLogSchema.index({ companyId: 1, createdAt: -1 });
inventoryLogSchema.index({ companyId: 1, operationId: 1, product: 1, type: 1 }, { unique: true });

// Enforce append-only immutability on InventoryLog
inventoryLogSchema.pre('save', function rejectNonNewSave() {
  if (!this.isNew) {
    throw new Error('InventoryLog entries are append-only and cannot be modified.');
  }
});
const rejectMutation = function () {
  throw new Error('InventoryLog entries are append-only and cannot be modified or deleted.');
};
inventoryLogSchema.pre('updateOne', rejectMutation);
inventoryLogSchema.pre('updateMany', rejectMutation);
inventoryLogSchema.pre('findOneAndUpdate', rejectMutation);
inventoryLogSchema.pre('deleteOne', rejectMutation);
inventoryLogSchema.pre('deleteMany', function rejectOrAllowTestReset() {
  if (process.env.NODE_ENV === 'test' && Object.keys(this.getFilter() || {}).length === 0) {
    return;
  }
  throw new Error('InventoryLog entries are append-only and cannot be modified or deleted.');
});
inventoryLogSchema.pre('findOneAndDelete', rejectMutation);
inventoryLogSchema.pre('replaceOne', rejectMutation);
inventoryLogSchema.pre('findOneAndReplace', rejectMutation);

const InventoryLog = mongoose.models.InventoryLog || mongoose.model('InventoryLog', inventoryLogSchema);
module.exports = InventoryLog;
