import React, { useState, useEffect } from 'react';
import { Dialog } from '@/components/ui/Dialog';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { InlineAlert } from '@/components/ui/InlineAlert';

export function ResetPasswordModal({
  isOpen,
  onClose,
  onSubmit,
  user = null,
  isLoading = false,
  serverError = '',
}) {
  const [newPassword, setNewPassword] = useState('');
  const [validationError, setValidationError] = useState('');

  useEffect(() => {
    setNewPassword('');
    setValidationError('');
  }, [isOpen, user]);

  if (!user) return null;

  const handleSubmit = (e) => {
    e.preventDefault();
    if (!newPassword || newPassword.length < 6) {
      setValidationError('New password must be at least 6 characters long.');
      return;
    }
    setValidationError('');
    onSubmit(user._id, newPassword);
  };

  const errMsg = validationError || serverError;

  return (
    <Dialog
      isOpen={isOpen}
      onClose={onClose}
      size="sm"
      title="Reset Password"
      description={`Set a new login password for ${user.fullName}.`}
      footer={
        <>
          <Button type="button" variant="outline" onClick={onClose} disabled={isLoading}>
            Cancel
          </Button>
          <Button type="submit" form="reset-staff-password-form" isLoading={isLoading}>
            Reset Password
          </Button>
        </>
      }
    >
      <form id="reset-staff-password-form" onSubmit={handleSubmit} className="space-y-4">
        {errMsg && (
          <InlineAlert variant="error" title="Error">
            <p>{errMsg}</p>
          </InlineAlert>
        )}
        <Input
          label="New Password"
          type="password"
          required
          value={newPassword}
          onChange={(e) => setNewPassword(e.target.value)}
          placeholder="Minimum 6 characters"
        />
      </form>
    </Dialog>
  );
}
