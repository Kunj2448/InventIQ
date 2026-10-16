const mongoose = require('mongoose');

const inventoryLogSchema = new mongoose.Schema(
  {
    product: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Product',
      required: [true, 'Log entry must reference a product'],
      index: true,
    },
    type: {
      type: String,
      enum: ['purchase', 'sale', 'adjustment', 'return'],
      required: [true, 'Log type is required'],
      index: true,
    },
    quantityChange: {
      type: Number,
      required: [true, 'Quantity change is required'],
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
    referenceId: {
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

const InventoryLog = mongoose.model('InventoryLog', inventoryLogSchema);
module.exports = InventoryLog;
