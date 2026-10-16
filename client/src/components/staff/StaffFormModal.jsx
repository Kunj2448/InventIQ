import React, { useState, useEffect } from 'react';
import { X, AlertCircle } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';

/**
 * StaffFormModal Component
 * Modal form for registering new staff members or editing existing employee permissions.
 */
export function StaffFormModal({
  isOpen,
  onClose,
  onSubmit,
  initialData = null,
  isLoading = false,
}) {
  const isEditMode = !!initialData;

  const [formData, setFormData] = useState({
    employeeId: '',
    fullName: '',
    email: '',
    password: '',
    phone: '',
    role: 'staff',
    isActive: true,
  });

  const [validationError, setValidationError] = useState(null);

  useEffect(() => {
    if (initialData) {
      setFormData({
        employeeId: initialData.employeeId || '',
        fullName: initialData.fullName || '',
        email: initialData.email || '',
        password: '',
        phone: initialData.phone || '',
        role: initialData.role || 'staff',
        isActive: initialData.isActive !== undefined ? initialData.isActive : true,
      });
    } else {
      setFormData({
        employeeId: `EMP-${Math.floor(1000 + Math.random() * 9000)}`,
        fullName: '',
        email: '',
        password: '',
        phone: '',
        role: 'staff',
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

    if (!formData.fullName.trim()) {
      setValidationError('Full name is required.');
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

    if (!isEditMode && (!formData.password || formData.password.length < 6)) {
      setValidationError('Password must be at least 6 characters long.');
      return;
    }

    if (!formData.phone.trim()) {
      setValidationError('Phone number is required.');
      return;
    }

    onSubmit({
      ...formData,
      fullName: formData.fullName.trim(),
      email: formData.email.trim().toLowerCase(),
      phone: formData.phone.trim(),
      employeeId: formData.employeeId.trim().toUpperCase(),
    });
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-gray-900/50 backdrop-blur-xs animate-fadeIn">
      <div className="relative w-full max-w-lg bg-white rounded-[14px] shadow-xl border border-[#E5E7EB] p-[28px] flex flex-col overflow-hidden transition-all duration-180 ease-out">
        {/* Header */}
        <div className="mb-5 pb-5 border-b border-[#E5E7EB] flex items-start justify-between bg-white">
          <div>
            <h3 className="text-[24px] font-bold text-gray-900 leading-tight">
              {isEditMode ? 'Edit Staff Profile' : 'Register Staff Account'}
            </h3>
            <p className="text-sm text-gray-500 mt-1">
              {isEditMode ? 'Modify employee information and access role.' : 'Create an internal login account for an employee.'}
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
        <form onSubmit={handleSubmit} className="space-y-6 text-sm">
          <div className="space-y-4">
            <h4 className="text-base font-semibold text-gray-900 mb-3">Employee Information</h4>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <Input
                label="Full Name *"
                name="fullName"
                placeholder="Enter full name"
                value={formData.fullName}
                onChange={handleChange}
                required
              />

              <Input
                label="Employee ID"
                name="employeeId"
                placeholder="Enter employee ID"
                value={formData.employeeId}
                onChange={handleChange}
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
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
                label="Phone Number *"
                name="phone"
                placeholder="Enter phone number"
                value={formData.phone}
                onChange={handleChange}
                required
              />
            </div>

            {!isEditMode && (
              <Input
                label="Initial Password *"
                name="password"
                type="password"
                placeholder="Enter initial password"
                value={formData.password}
                onChange={handleChange}
                required
              />
            )}
          </div>

          <div className="space-y-4">
            <h4 className="text-base font-semibold text-gray-900 mb-3">Permissions & Status</h4>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">
                  System Role <span className="text-red-500 font-medium ml-1">*</span>
                </label>
                <select
                  name="role"
                  value={formData.role}
                  onChange={handleChange}
                  className="w-full h-[44px] px-[12px] text-sm bg-white border border-gray-300 rounded-[10px] text-gray-900 focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20 focus:outline-none transition-colors duration-150 cursor-pointer"
                >
                  <option value="staff">Staff Member (POS & Catalog)</option>
                  <option value="admin">Administrator (Full Access)</option>
                </select>
              </div>

              <div className="flex items-center space-x-2.5 pt-7">
                <input
                  type="checkbox"
                  id="isActive"
                  name="isActive"
                  checked={formData.isActive}
                  onChange={handleChange}
                  className="h-4 w-4 rounded border-gray-300 text-blue-600 focus:ring-blue-500/20 cursor-pointer"
                />
                <label htmlFor="isActive" className="text-sm font-medium text-gray-700 cursor-pointer select-none">
                  Account Active (Can log in)
                </label>
              </div>
            </div>
          </div>

          {/* Modal Footer */}
          <div className="mt-6 pt-6 border-t border-[#E5E7EB] flex items-center justify-end space-x-3">
            <Button type="button" variant="secondary" onClick={onClose} disabled={isLoading}>
              Cancel
            </Button>
            <Button type="submit" variant="primary" isLoading={isLoading}>
              {isEditMode ? 'Update Staff Account' : 'Create Staff Account'}
            </Button>
          </div>
        </form>
      </div>
    </div>
  );
}
