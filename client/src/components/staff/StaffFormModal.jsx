import React, { useState, useEffect } from 'react';
import { Dialog } from '@/components/ui/Dialog';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { Select, Switch } from '@/components/ui/FormControls';
import { InlineAlert } from '@/components/ui/InlineAlert';

export function StaffFormModal({
  isOpen,
  onClose,
  onSubmit,
  initialData = null,
  isLoading = false,
  serverError = '',
}) {
  const isEditMode = Boolean(initialData?._id);

  const [formData, setFormData] = useState({
    employeeId: '',
    fullName: '',
    email: '',
    password: '',
    phone: '',
    role: 'staff',
    isActive: true,
  });
  const [validationError, setValidationError] = useState('');

  useEffect(() => {
    if (!isOpen) return;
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
    setValidationError('');
  }, [initialData, isOpen]);

  const handleSubmit = (e) => {
    e.preventDefault();
    if (!formData.fullName.trim() || !formData.email.trim()) {
      setValidationError('Full name and email address are required.');
      return;
    }
    if (!isEditMode && (!formData.password || formData.password.length < 6)) {
      setValidationError('Initial password must be at least 6 characters.');
      return;
    }
    setValidationError('');
    const payload = { ...formData };
    if (isEditMode) delete payload.password;
    onSubmit(payload);
  };

  const errMsg = validationError || serverError;

  return (
    <Dialog
      isOpen={isOpen}
      onClose={onClose}
      size="md"
      title={isEditMode ? 'Edit Staff Account' : 'Add Staff Account'}
      description={
        isEditMode
          ? 'Update team member role, contact details, or account status.'
          : 'Create a new staff or admin user account.'
      }
      footer={
        <>
          <Button type="button" variant="outline" onClick={onClose} disabled={isLoading}>
            Cancel
          </Button>
          <Button type="submit" form="staff-account-form" isLoading={isLoading}>
            {isEditMode ? 'Save Changes' : 'Create Account'}
          </Button>
        </>
      }
    >
      <form id="staff-account-form" onSubmit={handleSubmit} className="space-y-4">
        {errMsg && (
          <InlineAlert variant="error" title="Validation error">
            <p>{errMsg}</p>
          </InlineAlert>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
          <Input
            label="Full Name"
            required
            value={formData.fullName}
            onChange={(e) => setFormData((p) => ({ ...p, fullName: e.target.value }))}
            placeholder="e.g. Priya Patel"
          />
          <Input
            label="Employee ID"
            value={formData.employeeId}
            onChange={(e) => setFormData((p) => ({ ...p, employeeId: e.target.value }))}
            className="font-mono"
          />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
          <Input
            label="Email Address"
            type="email"
            required
            value={formData.email}
            onChange={(e) => setFormData((p) => ({ ...p, email: e.target.value }))}
            placeholder="name@company.com"
          />
          <Input
            label="Phone Number"
            value={formData.phone}
            onChange={(e) => setFormData((p) => ({ ...p, phone: e.target.value }))}
            placeholder="+91 98765 43210"
          />
        </div>

        {!isEditMode && (
          <Input
            label="Initial Password"
            type="password"
            required
            value={formData.password}
            onChange={(e) => setFormData((p) => ({ ...p, password: e.target.value }))}
            placeholder="Minimum 6 characters"
          />
        )}

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 items-end">
          <Select
            label="Role"
            value={formData.role}
            onChange={(e) => setFormData((p) => ({ ...p, role: e.target.value }))}
            options={[
              { value: 'staff', label: 'Staff (POS & Sales)' },
              { value: 'admin', label: 'Admin (Full Access)' },
            ]}
          />
          <div className="pb-1">
            <Switch
              label="Account Active"
              checked={formData.isActive}
              onCheckedChange={(checked) => setFormData((p) => ({ ...p, isActive: checked }))}
            />
          </div>
        </div>
      </form>
    </Dialog>
  );
}
