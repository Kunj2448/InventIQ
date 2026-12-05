import React, { useState, useEffect, useCallback, useRef } from 'react';
import { Trash2 } from 'lucide-react';
import { Dialog } from '@/components/ui/Dialog';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { Select } from '@/components/ui/FormControls';
import { InlineAlert } from '@/components/ui/InlineAlert';
import { SearchableSelect } from '@/components/common/SearchableSelect';
import supplierService from '@/services/supplierService';
import productService from '@/services/productService';
import { calculateCartTotals, roundMoney } from '@/utils/money';
import { formatCurrency } from '@/utils/formatters';

function createKey() {
  if (typeof crypto !== 'undefined' && crypto.randomUUID) {
    return crypto.randomUUID();
  }
  return `po-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

export function PurchaseEntryModal({
  isOpen,
  onClose,
  onSubmit,
  loading = false,
  serverError = '',
}) {
  const idempotencyKeyRef = useRef(createKey());
  const [supplierId, setSupplierId] = useState('');
  const [selectedSupplierObj, setSelectedSupplierObj] = useState(null);
  const [supplierInvoiceNumber, setSupplierInvoiceNumber] = useState('');
  const [purchaseDate, setPurchaseDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [items, setItems] = useState([]);
  const [discountInput, setDiscountInput] = useState('0');
  const [taxInput, setTaxInput] = useState('0');
  const [paymentMethod, setPaymentMethod] = useState('bank_transfer');
  const [paymentStatus, setPaymentStatus] = useState('paid');
  const [partialPaidInput, setPartialPaidInput] = useState('');
  const [notes, setNotes] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    if (!isOpen) return;
    idempotencyKeyRef.current = createKey();
    setSupplierId('');
    setSelectedSupplierObj(null);
    setSupplierInvoiceNumber('');
    setPurchaseDate(new Date().toISOString().slice(0, 10));
    setItems([]);
    setDiscountInput('0');
    setTaxInput('0');
    setPaymentMethod('bank_transfer');
    setPaymentStatus('paid');
    setPartialPaidInput('');
    setNotes('');
    setError('');
  }, [isOpen]);

  const fetchSuppliers = useCallback(async (search, signal) => {
    const res = await supplierService.getSupplierOptions({ search, limit: 25 }, signal);
    return (res?.data?.suppliers || []).map((s) => ({ _id: s._id, label: s.supplierName }));
  }, []);

  const fetchProducts = useCallback(async (search, signal) => {
    const res = await productService.getProducts(
      { status: 'active', search, limit: 25, sortBy: 'productName', sortOrder: 'asc' },
      signal
    );
    return (res?.data?.products || []).map((p) => ({
      _id: p._id,
      label: `${p.productName} (${p.sku})`,
      product: p,
    }));
  }, []);

  const handleAddProduct = (_val, opt) => {
    const prod = opt?.product;
    if (!prod) return;
    setItems((prev) => {
      if (prev.some((i) => i.product === prod._id)) return prev;
      return [
        ...prev,
        {
          product: prod._id,
          productName: prod.productName,
          sku: prod.sku,
          unit: prod.unit || 'pcs',
          quantity: 1,
          purchasePrice: prod.purchasePrice ?? 0,
        },
      ];
    });
  };

  const totals = calculateCartTotals(
    items.map((i) => ({ ...i, sellingPrice: i.purchasePrice })),
    Number(discountInput || 0),
    Number(taxInput || 0)
  );

  const resolvedPaidAmount =
    paymentStatus === 'paid'
      ? totals.totalPayable
      : paymentStatus === 'pending'
      ? 0
      : roundMoney(Number(partialPaidInput || 0));

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!supplierId) {
      setError('Please select an active supplier.');
      return;
    }
    if (items.length === 0) {
      setError('Add at least one product to the purchase order.');
      return;
    }
    for (const item of items) {
      if (!Number.isFinite(Number(item.quantity)) || Number(item.quantity) <= 0) {
        setError(`Enter a valid positive quantity for ${item.productName}.`);
        return;
      }
      if (!Number.isFinite(Number(item.purchasePrice)) || Number(item.purchasePrice) < 0) {
        setError(`Enter a valid non-negative unit cost for ${item.productName}.`);
        return;
      }
    }
    if (Number(discountInput || 0) > totals.grossAmount) {
      setError('Discount cannot exceed subtotal.');
      return;
    }
    if (
      paymentStatus === 'partial' &&
      (resolvedPaidAmount <= 0 || resolvedPaidAmount >= totals.totalPayable)
    ) {
      setError('Partial payment must be greater than 0 and less than total order value.');
      return;
    }

    setError('');
    await onSubmit({
      supplier: supplierId,
      supplierInvoiceNumber: supplierInvoiceNumber.trim(),
      purchaseDate,
      items: items.map((i) => ({
        product: i.product,
        quantity: Number(i.quantity),
        purchasePrice: roundMoney(Number(i.purchasePrice)),
      })),
      discountAmount: roundMoney(Number(discountInput || 0)),
      taxAmount: roundMoney(Number(taxInput || 0)),
      paymentMethod,
      paymentStatus,
      paidAmount: resolvedPaidAmount,
      notes: notes.trim(),
      idempotencyKey: idempotencyKeyRef.current,
    });
  };

  return (
    <Dialog
      isOpen={isOpen}
      onClose={onClose}
      size="xl"
      title="Record Purchase Order"
      description="Incoming purchase quantities increase stock atomically and update each product's current standard cost."
      footer={
        <>
          <Button type="button" variant="secondary" onClick={onClose} disabled={loading}>
            Cancel
          </Button>
          <Button type="submit" form="purchase-entry-form" isLoading={loading} disabled={loading}>
            Complete Purchase · {formatCurrency(totals.totalPayable, true)}
          </Button>
        </>
      }
    >
      <form id="purchase-entry-form" onSubmit={handleSubmit} className="space-y-5">
        {(serverError || error) && (
          <InlineAlert variant="error" title="Could not record purchase">
            {serverError || error}
          </InlineAlert>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
          <SearchableSelect
            label="Supplier"
            required
            value={supplierId}
            selectedOption={selectedSupplierObj}
            onChange={(val, opt) => {
              setSupplierId(val);
              setSelectedSupplierObj(opt);
            }}
            fetchOptions={fetchSuppliers}
            placeholder="Select active supplier..."
            searchPlaceholder="Search suppliers..."
          />
          <Input
            label="Supplier Invoice Ref (Optional)"
            placeholder="e.g., SUP-INV-884"
            value={supplierInvoiceNumber}
            onChange={(e) => setSupplierInvoiceNumber(e.target.value)}
          />
          <Input
            label="Purchase Date"
            type="date"
            value={purchaseDate}
            onChange={(e) => setPurchaseDate(e.target.value)}
          />
        </div>

        <div className="space-y-3">
          <SearchableSelect
            label="Add Product to Order"
            value=""
            onChange={handleAddProduct}
            fetchOptions={fetchProducts}
            placeholder="Search active products by name, SKU, or barcode..."
            searchPlaceholder="Type product name or SKU..."
          />

          {items.length > 0 && (
            <div className="rounded-lg border border-border overflow-x-auto">
              <table className="w-full text-xs text-left">
                <thead className="bg-muted/50 text-muted-foreground border-b border-border">
                  <tr>
                    <th className="py-2 px-3 font-medium">Product</th>
                    <th className="py-2 px-2 font-medium w-28">Quantity</th>
                    <th className="py-2 px-2 font-medium w-32">Unit Cost (₹)</th>
                    <th className="py-2 px-3 font-medium text-right">Subtotal</th>
                    <th className="py-2 px-2 w-10" />
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {items.map((item) => (
                    <tr key={item.product}>
                      <td className="py-2 px-3">
                        <p className="font-medium text-foreground">{item.productName}</p>
                        <p className="text-[11px] text-muted-foreground font-mono">
                          {item.sku} · {item.unit}
                        </p>
                      </td>
                      <td className="py-2 px-2">
                        <input
                          type="number"
                          min="1"
                          step="any"
                          aria-label={`Quantity for ${item.productName}`}
                          value={item.quantity}
                          onChange={(e) =>
                            setItems((prev) =>
                              prev.map((p) =>
                                p.product === item.product ? { ...p, quantity: e.target.value } : p
                              )
                            )
                          }
                          className="w-full h-8 px-2 rounded border border-input bg-surface text-foreground tabular-nums"
                        />
                      </td>
                      <td className="py-2 px-2">
                        <input
                          type="number"
                          min="0"
                          step="0.01"
                          aria-label={`Unit cost for ${item.productName}`}
                          value={item.purchasePrice}
                          onChange={(e) =>
                            setItems((prev) =>
                              prev.map((p) =>
                                p.product === item.product
                                  ? { ...p, purchasePrice: e.target.value }
                                  : p
                              )
                            )
                          }
                          className="w-full h-8 px-2 rounded border border-input bg-surface text-foreground tabular-nums"
                        />
                      </td>
                      <td className="py-2 px-3 text-right font-semibold tabular-nums">
                        {formatCurrency(
                          roundMoney(Number(item.quantity || 0) * Number(item.purchasePrice || 0)),
                          true
                        )}
                      </td>
                      <td className="py-2 px-2 text-right">
                        <button
                          type="button"
                          aria-label={`Remove ${item.productName}`}
                          onClick={() =>
                            setItems((prev) => prev.filter((p) => p.product !== item.product))
                          }
                          className="p-1 text-muted-foreground hover:text-destructive cursor-pointer"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
          <Input
            label="Discount (₹)"
            type="number"
            min="0"
            step="0.01"
            value={discountInput}
            onChange={(e) => setDiscountInput(e.target.value)}
          />
          <Input
            label="Tax (₹)"
            type="number"
            min="0"
            step="0.01"
            value={taxInput}
            onChange={(e) => setTaxInput(e.target.value)}
          />
          <Select
            label="Payment Method"
            value={paymentMethod}
            onChange={(e) => setPaymentMethod(e.target.value)}
            options={[
              { value: 'bank_transfer', label: 'Bank Transfer' },
              { value: 'upi', label: 'UPI' },
              { value: 'cash', label: 'Cash' },
              { value: 'card', label: 'Card' },
              { value: 'other', label: 'Other' },
            ]}
          />
          <Select
            label="Payment Status"
            value={paymentStatus}
            onChange={(e) => setPaymentStatus(e.target.value)}
            options={[
              { value: 'paid', label: 'Paid in Full' },
              { value: 'partial', label: 'Partial Payment' },
              { value: 'pending', label: 'Pending / Credit' },
            ]}
          />
        </div>

        {paymentStatus === 'partial' && (
          <Input
            label="Paid Amount (₹)"
            type="number"
            step="0.01"
            min="0.01"
            required
            placeholder="Enter amount paid to supplier"
            value={partialPaidInput}
            onChange={(e) => setPartialPaidInput(e.target.value)}
          />
        )}

        <Input
          label="Notes (Optional)"
          placeholder="Delivery challan or settlement remarks..."
          maxLength={500}
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
        />
      </form>
    </Dialog>
  );
}

