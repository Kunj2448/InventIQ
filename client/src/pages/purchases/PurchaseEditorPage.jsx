import React, { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ArrowLeft, PackagePlus, Trash2 } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { CurrencyInput } from '@/components/ui/NumberInput';
import { Select, Textarea } from '@/components/ui/FormControls';
import { FormSection } from '@/components/ui/FormSection';
import { SegmentedControl } from '@/components/ui/SegmentedControl';
import { TransactionSummary } from '@/components/ui/TransactionSummary';
import { Table, TableHeader, TableBody, TableRow, TableHead, TableCell } from '@/components/ui/Table';
import { InlineAlert } from '@/components/ui/InlineAlert';
import { ConfirmDialog } from '@/components/common/ConfirmDialog';
import { SearchableSelect } from '@/components/common/SearchableSelect';
import { useToast } from '@/context/ToastContext';
import supplierService from '@/services/supplierService';
import productService from '@/services/productService';
import purchaseService from '@/services/purchaseService';
import { formatCurrency } from '@/utils/formatters';
import { calculateCartTotals, createIdempotencyKey, roundMoney } from '@/utils/money';

const PAYMENT_METHODS = [
  { value: 'bank_transfer', label: 'Bank' },
  { value: 'cash', label: 'Cash' },
  { value: 'upi', label: 'UPI' },
  { value: 'card', label: 'Card' },
];

const PAYMENT_STATUSES = [
  { value: 'paid', label: 'Paid' },
  { value: 'partial', label: 'Partial' },
  { value: 'pending', label: 'Pending' },
];

export function PurchaseEditorPage() {
  const navigate = useNavigate();
  const { showToast } = useToast();
  const idempotencyKeyRef = useRef(createIdempotencyKey());

  const [supplierId, setSupplierId] = useState('');
  const [selectedSupplierObj, setSelectedSupplierObj] = useState(null);
  const [supplierInvoiceNumber, setSupplierInvoiceNumber] = useState('');
  const [purchaseDate, setPurchaseDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [items, setItems] = useState([]);
  const [discountAmount, setDiscountAmount] = useState('0');
  const [taxAmount, setTaxAmount] = useState('0');
  const [paymentMethod, setPaymentMethod] = useState('bank_transfer');
  const [paymentStatus, setPaymentStatus] = useState('paid');
  const [paidAmount, setPaidAmount] = useState('');
  const [notes, setNotes] = useState('');

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [discardOpen, setDiscardOpen] = useState(false);

  const isDirty = Boolean(
    supplierId || supplierInvoiceNumber.trim() || items.length > 0 || notes.trim()
  );

  useEffect(() => {
    if (!isDirty) return undefined;
    const handleBeforeUnload = (e) => {
      e.preventDefault();
      e.returnValue = '';
    };
    window.addEventListener('beforeunload', handleBeforeUnload);
    return () => window.removeEventListener('beforeunload', handleBeforeUnload);
  }, [isDirty]);

  const fetchSuppliers = useCallback(async (q, signal) => {
    const res = await supplierService.getSupplierOptions({ search: q, limit: 25 }, signal);
    return (res?.data?.suppliers || []).map((s) => ({ _id: s._id, label: s.supplierName }));
  }, []);

  const fetchProducts = useCallback(async (q, signal) => {
    const res = await productService.getProducts({ status: 'active', search: q, limit: 25 }, signal);
    return (res?.data?.products || []).map((p) => ({
      _id: p._id,
      label: `${p.productName} (${p.sku})`,
      product: p,
    }));
  }, []);

  const handleAddProduct = (_id, opt) => {
    const prod = opt?.product;
    if (!prod) return;
    setItems((prev) => {
      if (prev.some((i) => i.productId === prod._id)) {
        return prev.map((i) =>
          i.productId === prod._id ? { ...i, quantity: Number(i.quantity || 0) + 1 } : i
        );
      }
      return [
        ...prev,
        {
          productId: prod._id,
          productName: prod.productName,
          sku: prod.sku,
          unit: prod.unit || 'pcs',
          quantity: 1,
          unitCost: String(prod.purchasePrice ?? 0),
        },
      ];
    });
  };

  const updateItemField = (productId, field, value) => {
    setItems((prev) =>
      prev.map((i) => (i.productId === productId ? { ...i, [field]: value } : i))
    );
  };

  const removeItem = (productId) => {
    setItems((prev) => prev.filter((i) => i.productId !== productId));
  };

  const totals = useMemo(() => {
    return calculateCartTotals(
      items.map((i) => ({ quantity: Number(i.quantity || 0), unitPrice: Number(i.unitCost || 0) })),
      discountAmount,
      taxAmount
    );
  }, [items, discountAmount, taxAmount]);

  const effectivePaid = useMemo(() => {
    if (paymentStatus === 'paid') return totals.totalAmount;
    if (paymentStatus === 'pending') return 0;
    return roundMoney(Math.max(0, Number(paidAmount || 0)));
  }, [paymentStatus, paidAmount, totals.totalAmount]);

  const balanceDue = useMemo(
    () => roundMoney(Math.max(0, totals.totalAmount - effectivePaid)),
    [totals.totalAmount, effectivePaid]
  );

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');

    if (!supplierId) {
      setError('Please select a supplier.');
      return;
    }
    if (items.length === 0) {
      setError('Add at least one received product line item.');
      return;
    }
    for (const item of items) {
      const qty = Number(item.quantity);
      const cost = Number(item.unitCost);
      if (!Number.isInteger(qty) || qty <= 0) {
        setError(`Enter a valid positive whole quantity for ${item.productName}.`);
        return;
      }
      if (!Number.isFinite(cost) || cost < 0) {
        setError(`Enter a valid non-negative unit cost for ${item.productName}.`);
        return;
      }
    }
    if (totals.discountAmount > totals.subtotal) {
      setError('Discount cannot exceed subtotal.');
      return;
    }
    if (paymentStatus === 'partial') {
      const paid = Number(paidAmount || 0);
      if (!Number.isFinite(paid) || paid <= 0 || paid >= totals.totalAmount) {
        setError('Partial payment must be greater than 0 and less than total payable.');
        return;
      }
    }

    setSubmitting(true);
    try {
      const payload = {
        supplier: supplierId,
        supplierInvoiceNumber: supplierInvoiceNumber.trim(),
        purchaseDate: purchaseDate || undefined,
        items: items.map((i) => ({
          product: i.productId,
          quantity: Number(i.quantity),
          purchasePrice: Number(i.unitCost),
        })),
        discountAmount: totals.discountAmount,
        taxAmount: totals.taxAmount,
        paymentMethod,
        paymentStatus,
        paidAmount: effectivePaid,
        notes: notes.trim(),
      };

      const res = await purchaseService.createPurchase(payload, idempotencyKeyRef.current);
      if (res?.success) {
        showToast({
          title: 'Stock receipt recorded',
          message: 'Inventory quantities and supplier ledger updated.',
          variant: 'success',
        });
        navigate('/purchases');
      }
    } catch (err) {
      setError(err?.response?.data?.message || err?.message || 'Failed to record stock receipt.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} noValidate className="max-w-6xl mx-auto pb-8">
      <div className="mb-5 space-y-1">
        <Link
          to="/purchases"
          className="inline-flex items-center gap-1.5 text-xs font-medium text-muted-foreground hover:text-foreground"
        >
          <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
          <span>Purchases</span>
        </Link>
        <h1 className="text-xl font-semibold tracking-tight text-foreground">
          Record Stock Receipt
        </h1>
        <p className="text-xs text-muted-foreground">
          Recording a stock receipt immediately increments inventory quantities and updates product cost records.
        </p>
      </div>

      {error && (
        <InlineAlert variant="error" title="Validation error" className="mb-5">
          <p>{error}</p>
        </InlineAlert>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* Left Main Editor */}
        <div className="lg:col-span-8 space-y-5">
          <FormSection title="Supplier & Reference" description="Identify the vendor and supplier invoice details.">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div className="sm:col-span-1">
                <SearchableSelect
                  label="Supplier"
                  required
                  value={supplierId}
                  selectedOption={selectedSupplierObj}
                  fetchOptions={fetchSuppliers}
                  onChange={(val, opt) => {
                    setSupplierId(val);
                    setSelectedSupplierObj(opt);
                  }}
                  placeholder="Select supplier..."
                />
              </div>
              <Input
                label="Supplier Invoice Ref"
                value={supplierInvoiceNumber}
                onChange={(e) => setSupplierInvoiceNumber(e.target.value)}
                placeholder="e.g. SUP-INV-2026-18"
                className="font-mono"
              />
              <Input
                label="Receipt Date"
                type="date"
                value={purchaseDate}
                onChange={(e) => setPurchaseDate(e.target.value)}
              />
            </div>
          </FormSection>

          {/* Line Items Workspace (always visible, with meaningful empty state) */}
          <section className="rounded-[8px] border border-border bg-surface overflow-hidden">
            <div className="px-5 py-3.5 border-b border-border flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h3 className="text-sm font-semibold text-foreground">Received Line Items</h3>
                <p className="text-xs text-muted-foreground">
                  Search and add products to specify received quantities and unit purchase costs.
                </p>
              </div>
              <div className="w-full sm:w-72">
                <SearchableSelect
                  value=""
                  fetchOptions={fetchProducts}
                  onChange={handleAddProduct}
                  placeholder="Add product by name or SKU..."
                />
              </div>
            </div>

            {items.length === 0 ? (
              <div className="py-12 px-6 text-center">
                <PackagePlus className="h-8 w-8 text-muted-foreground/50 mx-auto mb-2" aria-hidden="true" />
                <p className="text-sm font-medium text-foreground">No items added yet</p>
                <p className="text-xs text-muted-foreground mt-1 max-w-sm mx-auto">
                  Use the product selector above to add items received in this supplier delivery.
                </p>
              </div>
            ) : (
              <Table>
                <TableHeader>
                  <TableRow className="hover:bg-transparent">
                    <TableHead>Product</TableHead>
                    <TableHead className="w-28" align="right">Quantity</TableHead>
                    <TableHead className="w-36" align="right">Unit Cost</TableHead>
                    <TableHead className="w-32" align="right">Line Total</TableHead>
                    <TableHead className="w-12" />
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {items.map((item) => {
                    const lineTotal = roundMoney(Number(item.quantity || 0) * Number(item.unitCost || 0));
                    return (
                      <TableRow key={item.productId} className="hover:bg-transparent">
                        <TableCell>
                          <p className="font-medium text-foreground">{item.productName}</p>
                          <p className="text-[11px] font-mono text-muted-foreground">{item.sku}</p>
                        </TableCell>
                        <TableCell align="right">
                          <input
                            type="number"
                            min="1"
                            step="1"
                            aria-label={`Quantity for ${item.productName}`}
                            value={item.quantity}
                            onChange={(e) => updateItemField(item.productId, 'quantity', e.target.value)}
                            className="h-8 w-20 rounded-[5px] border border-input bg-surface px-2 text-right text-xs tabular-nums focus:outline-none focus:border-ring"
                          />
                        </TableCell>
                        <TableCell align="right">
                          <input
                            type="number"
                            min="0"
                            step="0.01"
                            aria-label={`Unit cost for ${item.productName}`}
                            value={item.unitCost}
                            onChange={(e) => updateItemField(item.productId, 'unitCost', e.target.value)}
                            className="h-8 w-28 rounded-[5px] border border-input bg-surface px-2 text-right text-xs tabular-nums focus:outline-none focus:border-ring"
                          />
                        </TableCell>
                        <TableCell align="right" numeric className="font-semibold">
                          {formatCurrency(lineTotal)}
                        </TableCell>
                        <TableCell align="right">
                          <button
                            type="button"
                            aria-label={`Remove ${item.productName}`}
                            onClick={() => removeItem(item.productId)}
                            className="p-1.5 rounded-[4px] text-muted-foreground hover:text-destructive hover:bg-[var(--iq-destructive-bg)] cursor-pointer"
                          >
                            <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                          </button>
                        </TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
            )}
          </section>

          <FormSection title="Notes" description="Optional delivery or inspection remarks.">
            <Textarea
              rows={2}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Delivery batch notes, damaged box remarks..."
            />
          </FormSection>
        </div>

        {/* Right Sticky Summary */}
        <aside className="lg:col-span-4 lg:sticky lg:top-16 rounded-[8px] border border-border bg-surface p-5 space-y-4">
          <h3 className="text-sm font-semibold text-foreground border-b border-border pb-3">
            Payment & Receipt Summary
          </h3>

          <div className="grid grid-cols-2 gap-3">
            <CurrencyInput
              label="Discount"
              value={discountAmount}
              onChange={(e) => setDiscountAmount(e.target.value)}
            />
            <CurrencyInput
              label="Tax"
              value={taxAmount}
              onChange={(e) => setTaxAmount(e.target.value)}
            />
          </div>

          <div className="space-y-2">
            <label className="block text-[13px] font-medium text-foreground">Payment Method</label>
            <SegmentedControl
              fullWidth
              size="sm"
              ariaLabel="Payment method"
              value={paymentMethod}
              onChange={setPaymentMethod}
              options={PAYMENT_METHODS}
            />
          </div>

          <div className="space-y-2">
            <label className="block text-[13px] font-medium text-foreground">Payment Status</label>
            <SegmentedControl
              fullWidth
              size="sm"
              ariaLabel="Payment status"
              value={paymentStatus}
              onChange={setPaymentStatus}
              options={PAYMENT_STATUSES}
            />
          </div>

          {paymentStatus === 'partial' && (
            <CurrencyInput
              label="Amount Paid Now"
              placeholder="0.00"
              value={paidAmount}
              onChange={(e) => setPaidAmount(e.target.value)}
            />
          )}

          <div className="pt-2 border-t border-border">
            <TransactionSummary
              rows={[
                { label: 'Line Items', formatted: `${items.length}` },
                { label: 'Subtotal', amount: totals.subtotal },
                ...(totals.discountAmount > 0
                  ? [{ label: 'Discount', formatted: `-${formatCurrency(totals.discountAmount)}` }]
                  : []),
                ...(totals.taxAmount > 0 ? [{ label: 'Tax', amount: totals.taxAmount }] : []),
                { label: 'Paid Amount', amount: effectivePaid, tone: 'positive' },
                ...(balanceDue > 0
                  ? [{ label: 'Balance Payable', amount: balanceDue, tone: 'warning' }]
                  : []),
              ]}
              totalLabel="Total Receipt Value"
              totalAmount={totals.totalAmount}
            />
          </div>

          <div className="pt-2 flex flex-col gap-2">
            <Button
              type="submit"
              variant="primary"
              size="lg"
              className="w-full"
              isLoading={submitting}
              disabled={!supplierId || items.length === 0 || submitting}
            >
              Record Stock Receipt
            </Button>
            <Button
              type="button"
              variant="outline"
              size="md"
              className="w-full"
              onClick={() => (isDirty ? setDiscardOpen(true) : navigate('/purchases'))}
              disabled={submitting}
            >
              Cancel
            </Button>
          </div>
        </aside>
      </div>

      <ConfirmDialog
        isOpen={discardOpen}
        onClose={() => setDiscardOpen(false)}
        onConfirm={() => {
          setDiscardOpen(false);
          navigate('/purchases');
        }}
        variant="warning"
        title="Discard stock receipt?"
        message="You have unsaved items in this stock receipt. Leaving will discard them."
        confirmText="Discard"
      />
    </form>
  );
}

export default PurchaseEditorPage;
