import React, { useState, useEffect } from 'react';
import { Dialog } from '@/components/ui/Dialog';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { Textarea } from '@/components/ui/FormControls';
import { InlineAlert } from '@/components/ui/InlineAlert';

const INITIAL_FORM = {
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
};

export function SupplierFormModal({
  isOpen,
  onClose,
  onSubmit,
  initialData = null,
  loading = false,
  serverError = '',
}) {
  const isEdit = Boolean(initialData?._id);
  const [form, setForm] = useState(INITIAL_FORM);
  const [errors, setErrors] = useState({});

  useEffect(() => {
    if (!isOpen) return;
    if (initialData) {
      setForm({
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
        isActive: initialData.isActive !== undefined ? Boolean(initialData.isActive) : true,
      });
    } else {
      setForm(INITIAL_FORM);
    }
    setErrors({});
  }, [isOpen, initialData]);

  const validate = () => {
    const nextErrors = {};
    if (!form.supplierName.trim() || form.supplierName.trim().length < 2) {
      nextErrors.supplierName = 'Supplier name must be at least 2 characters.';
    }
    if (!form.contactPerson.trim() || form.contactPerson.trim().length < 2) {
      nextErrors.contactPerson = 'Contact person must be at least 2 characters.';
    }
    if (!form.phone.trim() || form.phone.trim().length < 5) {
      nextErrors.phone = 'Enter a valid phone number.';
    }
    const emailRe = /^[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$/;
    if (!form.email.trim() || !emailRe.test(form.email.trim())) {
      nextErrors.email = 'Enter a valid email address.';
    }
    if (!form.address.trim() || form.address.trim().length < 3) {
      nextErrors.address = 'Address must be at least 3 characters.';
    }
    setErrors(nextErrors);
    return Object.keys(nextErrors).length === 0;
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!validate() || loading) return;

    await onSubmit({
      supplierName: form.supplierName.trim(),
      contactPerson: form.contactPerson.trim(),
      phone: form.phone.trim(),
      email: form.email.trim().toLowerCase(),
      gstNumber: form.gstNumber.trim().toUpperCase(),
      address: form.address.trim(),
      city: form.city.trim(),
      state: form.state.trim(),
      pincode: form.pincode.trim(),
      notes: form.notes.trim(),
      isActive: form.isActive,
    });
  };

  return (
    <Dialog
      isOpen={isOpen}
      onClose={onClose}
      size="lg"
      title={isEdit ? 'Edit Supplier' : 'Add New Supplier'}
      description={
        isEdit
          ? 'Update vendor contact details, address, and active status.'
          : 'Register a vendor or wholesale distributor for purchase orders.'
      }
      footer={
        <>
          <Button type="button" variant="secondary" onClick={onClose} disabled={loading}>
            Cancel
          </Button>
          <Button type="submit" form="supplier-form" isLoading={loading} disabled={loading}>
            {isEdit ? 'Save Changes' : 'Create Supplier'}
          </Button>
        </>
      }
    >
      <form id="supplier-form" onSubmit={handleSubmit} className="space-y-5">
        {serverError && (
          <InlineAlert variant="error" title="Could not save supplier">
            {serverError}
          </InlineAlert>
        )}

        <div className="space-y-3">
          <h3 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground border-b border-border pb-1.5">
            Business Information
          </h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <Input
              label="Supplier / Company Name"
              required
              placeholder="e.g., Shree Electronics Distributors"
              value={form.supplierName}
              onChange={(e) => setForm((f) => ({ ...f, supplierName: e.target.value }))}
              error={errors.supplierName}
            />
            <Input
              label="GSTIN (Optional)"
              placeholder="e.g., 24ABCDE1234F1Z5"
              value={form.gstNumber}
              onChange={(e) => setForm((f) => ({ ...f, gstNumber: e.target.value.toUpperCase() }))}
            />
          </div>
        </div>

        <div className="space-y-3">
          <h3 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground border-b border-border pb-1.5">
            Contact Information
          </h3>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
            <Input
              label="Contact Person"
              required
              placeholder="e.g., Rajesh Patel"
              value={form.contactPerson}
              onChange={(e) => setForm((f) => ({ ...f, contactPerson: e.target.value }))}
              error={errors.contactPerson}
            />
            <Input
              label="Phone Number"
              required
              placeholder="e.g., +91 98250 11223"
              value={form.phone}
              onChange={(e) => setForm((f) => ({ ...f, phone: e.target.value }))}
              error={errors.phone}
            />
            <Input
              label="Email Address"
              type="email"
              required
              placeholder="e.g., orders@vendor.in"
              value={form.email}
              onChange={(e) => setForm((f) => ({ ...f, email: e.target.value }))}
              error={errors.email}
            />
          </div>
        </div>

        <div className="space-y-3">
          <h3 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground border-b border-border pb-1.5">
            Address
          </h3>
          <Input
            label="Street Address"
            required
            placeholder="e.g., Ring Road, Titanium Center"
            value={form.address}
            onChange={(e) => setForm((f) => ({ ...f, address: e.target.value }))}
            error={errors.address}
          />
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
            <Input
              label="City"
              placeholder="Surat"
              value={form.city}
              onChange={(e) => setForm((f) => ({ ...f, city: e.target.value }))}
            />
            <Input
              label="State"
              placeholder="Gujarat"
              value={form.state}
              onChange={(e) => setForm((f) => ({ ...f, state: e.target.value }))}
            />
            <Input
              label="Pincode"
              placeholder="395002"
              value={form.pincode}
              onChange={(e) => setForm((f) => ({ ...f, pincode: e.target.value }))}
            />
          </div>
        </div>

        <div className="space-y-3">
          <h3 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground border-b border-border pb-1.5">
            Additional Information
          </h3>
          <Textarea
            label="Notes (Optional)"
            placeholder="Payment terms, delivery schedule, or warranty notes..."
            maxLength={500}
            value={form.notes}
            onChange={(e) => setForm((f) => ({ ...f, notes: e.target.value }))}
          />
          <label className="flex items-center gap-2.5 text-xs text-foreground cursor-pointer select-none">
            <input
              type="checkbox"
              checked={form.isActive}
              onChange={(e) => setForm((f) => ({ ...f, isActive: e.target.checked }))}
              className="h-4 w-4 rounded border-border accent-primary cursor-pointer"
            />
            <span>Active supplier (available for new purchase orders)</span>
          </label>
        </div>
      </form>
    </Dialog>
  );
}
