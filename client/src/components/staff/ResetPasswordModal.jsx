import React, { useState, useEffect } from 'react';
import { X, AlertCircle } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';

/**
 * ResetPasswordModal Component
 * Security dialog allowing Admin to force reset a staff member's login password.
 */
export function ResetPasswordModal({
  isOpen,
  onClose,
  onSubmit,
  user = null,
  isLoading = false,
}) {
  const [newPassword, setNewPassword] = useState('');
  const [validationError, setValidationError] = useState(null);

  useEffect(() => {
    setNewPassword('');
    setValidationError(null);
  }, [isOpen, user]);

  if (!isOpen || !user) return null;

  const handleSubmit = (e) => {
    e.preventDefault();

    if (!newPassword || newPassword.length < 6) {
      setValidationError('New password must be at least 6 characters long.');
      return;
    }

    onSubmit(user._id, newPassword);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-gray-900/50 backdrop-blur-xs animate-fadeIn">
      <div className="relative w-full max-w-md bg-white rounded-[14px] shadow-xl border border-[#E5E7EB] p-[28px] flex flex-col overflow-hidden transition-all duration-180 ease-out">
        {/* Header */}
        <div className="mb-5 pb-5 border-b border-[#E5E7EB] flex items-start justify-between bg-white">
          <div>
            <h3 className="text-[24px] font-bold text-gray-900 leading-tight">Reset Staff Password</h3>
            <p className="text-sm text-gray-500 mt-1">Override password for staff security.</p>
          </div>
          <button
            onClick={onClose}
            className="p-2 text-gray-400 hover:text-gray-600 hover:bg-gray-100 rounded-full transition-colors cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* User Badge */}
        <div className="mb-4 p-3.5 bg-gray-50 border border-gray-200 rounded-[10px] flex items-center justify-between text-sm">
          <div>
            <span className="font-semibold text-gray-900 block">{user.fullName}</span>
            <span className="text-gray-500 text-xs">{user.email}</span>
          </div>
          <span className="px-2.5 py-0.5 rounded text-xs font-semibold bg-gray-200 text-gray-700 capitalize">
            {user.role}
          </span>
        </div>

        {/* Validation Alert */}
        {validationError && (
          <div className="mb-4 p-3 bg-red-50 border border-red-200 rounded-[10px] flex items-center space-x-2 text-red-700 text-xs font-medium">
            <AlertCircle className="h-4 w-4 shrink-0 text-red-600" />
            <span>⚠️ {validationError}</span>
          </div>
        )}

        {/* Form Body */}
        <form onSubmit={handleSubmit} className="space-y-4 text-sm">
          <Input
            label="New Password *"
            name="newPassword"
            type="password"
            placeholder="Enter new password..."
            value={newPassword}
            onChange={(e) => {
              setNewPassword(e.target.value);
              setValidationError(null);
            }}
            required
          />

          <div className="mt-6 pt-6 border-t border-[#E5E7EB] flex items-center justify-end space-x-3">
            <Button type="button" variant="secondary" onClick={onClose} disabled={isLoading}>
              Cancel
            </Button>
            <Button type="submit" variant="primary" isLoading={isLoading}>
              Reset Password
            </Button>
          </div>
        </form>
      </div>
    </div>
  );
}
