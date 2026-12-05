import React, { useState, useEffect } from 'react';
import { Dialog } from '@/components/ui/Dialog';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { Select } from '@/components/ui/FormControls';
import { InlineAlert } from '@/components/ui/InlineAlert';
import { formatCurrency } from '@/utils/formatters';

/**
 * Shared atomic payment recording modal for both Sales receivables and Supplier payables.
 */
export function RecordPaymentModal({
  isOpen,
  onClose,
  onSubmit,
  title = 'Record Payment',
  invoiceNumber = '',
  totalAmount = 0,
  paidAmount = 0,
  defaultMethod = 'cash',
  loading = false,
  serverError = '',
}) {
  const remaining = Math.max(0, Number((Number(totalAmount) - Number(paidAmount)).toFixed(2)));
  const [amount, setAmount] = useState('');
  const [paymentMethod, setPaymentMethod] = useState(defaultMethod);
  const [note, setNote] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    if (!isOpen) return;
    setAmount(remaining > 0 ? String(remaining) : '');
    setPaymentMethod(defaultMethod);
    setNote('');
    setError('');
  }, [isOpen, remaining, defaultMethod]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    const num = Number(amount);
    if (!Number.isFinite(num) || num <= 0) {
      setError('Enter a valid positive payment amount.');
      return;
    }
    if (num > remaining + 0.001) {
      setError(`Amount cannot exceed remaining balance (${formatCurrency(remaining, true)}).`);
      return;
    }
    setError('');
    await onSubmit({
      amount: Number(num.toFixed(2)),
      paymentMethod,
      note: note.trim(),
    });
  };

  return (
    <Dialog
      isOpen={isOpen}
      onClose={onClose}
      size="sm"
      title={title}
      description={invoiceNumber ? `Invoice ${invoiceNumber}` : undefined}
      footer={
        <>
          <Button type="button" variant="secondary" onClick={onClose} disabled={loading}>
            Cancel
          </Button>
          <Button type="submit" form="record-payment-form" isLoading={loading} disabled={loading}>
            Save Payment
          </Button>
        </>
      }
    >
      <form id="record-payment-form" onSubmit={handleSubmit} className="space-y-4">
        {(serverError || error) && (
          <InlineAlert variant="error" title="Payment error">
            {serverError || error}
          </InlineAlert>
        )}

        <div className="p-3 rounded-lg border border-border bg-muted/20 text-xs space-y-1 tabular-nums">
          <div className="flex justify-between">
            <span className="text-muted-foreground">Total Amount:</span>
            <span className="font-semibold text-foreground">{formatCurrency(totalAmount, true)}</span>
          </div>
          <div className="flex justify-between">
            <span className="text-muted-foreground">Already Paid:</span>
            <span className="font-medium text-foreground">{formatCurrency(paidAmount, true)}</span>
          </div>
          <div className="flex justify-between pt-1 border-t border-border">
            <span className="text-muted-foreground">Remaining Balance:</span>
            <span className="font-bold text-[var(--iq-warning)]">{formatCurrency(remaining, true)}</span>
          </div>
        </div>

        <Input
          label="Payment Amount (₹)"
          type="number"
          step="0.01"
          min="0.01"
          max={remaining}
          required
          value={amount}
          onChange={(e) => setAmount(e.target.value)}
        />

        <Select
          label="Payment Method"
          value={paymentMethod}
          onChange={(e) => setPaymentMethod(e.target.value)}
          options={[
            { value: 'cash', label: 'Cash' },
            { value: 'upi', label: 'UPI' },
            { value: 'card', label: 'Card' },
            { value: 'bank_transfer', label: 'Bank Transfer' },
            { value: 'other', label: 'Other' },
          ]}
        />

        <Input
          label="Note (Optional)"
          placeholder="Reference number or remark..."
          maxLength={300}
          value={note}
          onChange={(e) => setNote(e.target.value)}
        />
      </form>
    </Dialog>
  );
}

