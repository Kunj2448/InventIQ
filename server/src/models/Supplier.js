const mongoose = require('mongoose');

/**
 * Supplier Schema
 * Purpose: Store vendor and wholesale distributor contact, address, GST, and location details.
 * Tracks source entities for purchase orders, supply chain records, and inventory restocking.
 */
const supplierSchema = new mongoose.Schema(
  {
    supplierName: {
      type: String,
      required: [true, 'Supplier name is required'],
      trim: true,
      minlength: [2, 'Supplier name must be at least 2 characters long'],
      maxlength: [100, 'Supplier name cannot exceed 100 characters'],
      index: true,
    },
    contactPerson: {
      type: String,
      trim: true,
      maxlength: [100, 'Contact person name cannot exceed 100 characters'],
      default: '',
    },
    phone: {
      type: String,
      required: [true, 'Supplier phone number is required'],
      trim: true,
    },
    email: {
      type: String,
      required: [true, 'Supplier email is required'],
      lowercase: true,
      trim: true,
      match: [
        /^[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$/,
        'Please provide a valid supplier email address',
      ],
    },
    address: {
      type: String,
      required: [true, 'Supplier address is required'],
      trim: true,
      maxlength: [300, 'Address cannot exceed 300 characters'],
    },
    city: {
      type: String,
      trim: true,
      default: '',
    },
    state: {
      type: String,
      trim: true,
      default: '',
    },
    pincode: {
      type: String,
      trim: true,
      default: '',
    },
    gstNumber: {
      type: String,
      trim: true,
      uppercase: true,
      default: '',
    },
    notes: {
      type: String,
      trim: true,
      maxlength: [500, 'Notes cannot exceed 500 characters'],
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

supplierSchema.index({ email: 1 });
supplierSchema.index({ isActive: 1, supplierName: 1 });

const Supplier = mongoose.models.Supplier || mongoose.model('Supplier', supplierSchema);
module.exports = Supplier;
