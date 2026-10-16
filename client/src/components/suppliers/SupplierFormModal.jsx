import React, { useState, useEffect } from 'react';
import { X, AlertCircle } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';

/**
 * SupplierFormModal Component
 * Modal form used for Creating new suppliers and Editing existing supplier profiles.
 */
export function SupplierFormModal({
  isOpen,
  onClose,
  onSubmit,
  initialData = null,
  isLoading = false,
}) {
  const isEditMode = !!initialData;

  const [formData, setFormData] = useState({
    supplierName: '',
    contactPerson: '',
    phone: '',
    email: '',
    gstNumber: '',
    address: '',
    city: '',
    state: '',
    pincode: '',
    notes: '',
    isActive: true,
  });

  const [validationError, setValidationError] = useState(null);

  useEffect(() => {
    if (initialData) {
      setFormData({
        supplierName: initialData.supplierName || '',
        contactPerson: initialData.contactPerson || '',
        phone: initialData.phone || '',
        email: initialData.email || '',
        gstNumber: initialData.gstNumber || '',
        address: initialData.address || '',
        city: initialData.city || '',
        state: initialData.state || '',
        pincode: initialData.pincode || '',
        notes: initialData.notes || '',
        isActive: initialData.isActive !== undefined ? initialData.isActive : true,
      });
    } else {
      setFormData({
        supplierName: '',
        contactPerson: '',
        phone: '',
        email: '',
        gstNumber: '',
        address: '',
        city: '',
        state: '',
        pincode: '',
        notes: '',
        isActive: true,
      });
    }
    setValidationError(null);
  }, [initialData, isOpen]);

  if (!isOpen) return null;

  const handleChange = (e) => {
    const { name, value, type, checked } = e.target;
    setFormData((prev) => ({
      ...prev,
      [name]: type === 'checkbox' ? checked : value,
    }));
    setValidationError(null);
  };

  const handleSubmit = (e) => {
    e.preventDefault();

    if (!formData.supplierName.trim()) {
      setValidationError('Supplier name is required.');
      return;
    }
    if (!formData.phone.trim()) {
      setValidationError('Phone number is required.');
      return;
    }
    if (!formData.email.trim()) {
      setValidationError('Email address is required.');
      return;
    }

    const emailRegex = /^\w+([.-]?\w+)*@\w+([.-]?\w+)*(\.\w{2,3})+$/;
    if (!emailRegex.test(formData.email.trim())) {
      setValidationError('Please enter a valid email address.');
      return;
    }

    if (!formData.address.trim()) {
      setValidationError('Street address is required.');
      return;
    }

    onSubmit({
      ...formData,
      supplierName: formData.supplierName.trim(),
      contactPerson: formData.contactPerson.trim(),
      phone: formData.phone.trim(),
      email: formData.email.trim().toLowerCase(),
      address: formData.address.trim(),
      city: formData.city.trim(),
      state: formData.state.trim(),
      pincode: formData.pincode.trim(),
      gstNumber: formData.gstNumber.trim().toUpperCase(),
      notes: formData.notes.trim(),
    });
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-gray-900/50 backdrop-blur-xs animate-fadeIn">
      <div className="relative w-full max-w-2xl bg-white rounded-[14px] shadow-xl border border-[#E5E7EB] p-[28px] max-h-[90vh] flex flex-col overflow-hidden transition-all duration-180 ease-out">
        {/* Header */}
        <div className="mb-5 pb-5 border-b border-[#E5E7EB] flex items-start justify-between bg-white">
          <div>
            <h3 className="text-[24px] font-bold text-gray-900 leading-tight">
              {isEditMode ? 'Edit Supplier Profile' : 'Add New Supplier'}
            </h3>
            <p className="text-sm text-gray-500 mt-1">
              {isEditMode ? 'Update vendor contact & billing details.' : 'Register a new wholesale vendor or distributor.'}
            </p>
          </div>
          <button
            onClick={onClose}
            className="p-2 text-gray-400 hover:text-gray-600 hover:bg-gray-100 rounded-full transition-colors cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Validation Alert */}
        {validationError && (
          <div className="mb-4 p-3 bg-red-50 border border-red-200 rounded-[10px] flex items-center space-x-2 text-red-700 text-xs font-medium">
            <AlertCircle className="h-4 w-4 shrink-0 text-red-600" />
            <span>⚠️ {validationError}</span>
          </div>
        )}

        {/* Form Body */}
        <form onSubmit={handleSubmit} className="overflow-y-auto space-y-6 text-sm pr-1">
          {/* Section: Basic & Contact Info */}
          <div className="space-y-4">
            <h4 className="text-base font-semibold text-gray-900 mb-3">Basic Information</h4>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <Input
                label="Supplier Name *"
                name="supplierName"
                placeholder="Enter supplier name"
                value={formData.supplierName}
                onChange={handleChange}
                required
              />

              <Input
                label="Contact Person"
                name="contactPerson"
                placeholder="Enter contact person name"
                value={formData.contactPerson}
                onChange={handleChange}
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <Input
                label="Phone Number *"
                name="phone"
                placeholder="Enter phone number"
                value={formData.phone}
                onChange={handleChange}
                required
              />

              <Input
                label="Email Address *"
                name="email"
                type="email"
                placeholder="Enter email address"
                value={formData.email}
                onChange={handleChange}
                required
              />

              <Input
                label="GST Number"
                name="gstNumber"
                placeholder="Enter GST number"
                value={formData.gstNumber}
                onChange={handleChange}
              />
            </div>
          </div>

          {/* Section: Address Details */}
          <div className="space-y-4">
            <h4 className="text-base font-semibold text-gray-900 mb-3">Address Details</h4>
            <Input
              label="Street Address *"
              name="address"
              placeholder="Enter street address"
              value={formData.address}
              onChange={handleChange}
              required
            />

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <Input
                label="City"
                name="city"
                placeholder="Enter city"
                value={formData.city}
                onChange={handleChange}
              />

              <Input
                label="State / Province"
                name="state"
                placeholder="Enter state"
                value={formData.state}
                onChange={handleChange}
              />

              <Input
                label="Pincode / Zip Code"
                name="pincode"
                placeholder="Enter pincode"
                value={formData.pincode}
                onChange={handleChange}
              />
            </div>
          </div>

          {/* Section: Additional Information */}
          <div className="space-y-4">
            <h4 className="text-base font-semibold text-gray-900 mb-3">Additional Information</h4>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">Supplier Notes</label>
              <textarea
                name="notes"
                rows="3"
                placeholder="Enter description..."
                value={formData.notes}
                onChange={handleChange}
                className="w-full h-[110px] p-[12px] text-sm bg-white border border-gray-300 rounded-[10px] text-gray-900 placeholder:text-gray-400 focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20 focus:outline-none transition-colors duration-150 resize-none"
              />
            </div>

            <div className="flex items-center space-x-2.5 pt-1">
              <input
                type="checkbox"
                id="isActive"
                name="isActive"
                checked={formData.isActive}
                onChange={handleChange}
                className="h-4 w-4 rounded border-gray-300 text-blue-600 focus:ring-blue-500/20 cursor-pointer"
              />
              <label htmlFor="isActive" className="text-sm font-medium text-gray-700 cursor-pointer select-none">
                Supplier Active (Available for product & purchase order assignment)
              </label>
            </div>
          </div>

          {/* Modal Footer */}
          <div className="mt-6 pt-6 border-t border-[#E5E7EB] flex items-center justify-end space-x-3">
            <Button type="button" variant="secondary" onClick={onClose} disabled={isLoading}>
              Cancel
            </Button>
            <Button type="submit" variant="primary" isLoading={isLoading}>
              {isEditMode ? 'Update Supplier' : 'Add Supplier'}
            </Button>
          </div>
        </form>
      </div>
    </div>
  );
}
