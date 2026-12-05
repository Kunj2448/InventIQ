import React, { useState, useEffect, useCallback, useRef } from 'react';
import { Link } from 'react-router-dom';
import {
  Search,
  Barcode,
  ShoppingCart,
  Plus,
  Minus,
  Trash2,
  CheckCircle2,
  Printer,
  ArrowRight,
  Package,
  Keyboard,
  ChevronDown,
  ChevronUp,
  LayoutGrid,
  List,
} from 'lucide-react';
import { PageHeader } from '@/components/common/PageHeader';
import { SearchableSelect } from '@/components/common/SearchableSelect';
import { ConfirmDialog } from '@/components/common/ConfirmDialog';
import { EmptyState } from '@/components/common/EmptyState';
import { ErrorCard } from '@/components/common/ErrorCard';
import { Dialog, Drawer } from '@/components/ui/Dialog';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { Select } from '@/components/ui/FormControls';
import { StatusBadge } from '@/components/ui/StatusBadge';
import { InlineAlert } from '@/components/ui/InlineAlert';
import { ReceiptModal } from '@/components/sales/ReceiptModal';
import { useDebounce } from '@/hooks/useDebounce';
import { useToast } from '@/context/ToastContext';
import productService from '@/services/productService';
import categoryService from '@/services/categoryService';
import saleService from '@/services/saleService';
import { calculateCartTotals, roundMoney } from '@/utils/money';
import { formatCurrency } from '@/utils/formatters';

function createIdempotencyKey() {
  if (typeof crypto !== 'undefined' && crypto.randomUUID) {
    return crypto.randomUUID();
  }
  return `sale-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

export function POSPage() {
  const { showToast } = useToast();

  const searchInputRef = useRef(null);
  const barcodeInputRef = useRef(null);
  const idempotencyKeyRef = useRef(createIdempotencyKey());
  const abortRef = useRef(null);

  // Product Browser State
  const [searchTerm, setSearchTerm] = useState('');
  const debouncedSearch = useDebounce(searchTerm, 250);
  const [barcodeInput, setBarcodeInput] = useState('');
  const [categoryId, setCategoryId] = useState('all');
  const [selectedCategoryObj, setSelectedCategoryObj] = useState(null);
  const [viewMode, setViewMode] = useState('grid');
  const [products, setProducts] = useState([]);
  const [productsLoading, setProductsLoading] = useState(true);
  const [productsError, setProductsError] = useState('');
  const [barcodeLoading, setBarcodeLoading] = useState(false);

  // Cart & Checkout State
  const [cart, setCart] = useState([]);
  const [customerOpen, setCustomerOpen] = useState(false);
  const [customerName, setCustomerName] = useState('');
  const [customerPhone, setCustomerPhone] = useState('');
  const [notes, setNotes] = useState('');
  const [discountInput, setDiscountInput] = useState('0');
  const [taxInput, setTaxInput] = useState('0');
  const [paymentMethod, setPaymentMethod] = useState('cash');
  const [paymentStatus, setPaymentStatus] = useState('paid');
  const [partialPaidInput, setPartialPaidInput] = useState('');
  const [cashTenderedInput, setCashTenderedInput] = useState('');

  // Mobile Cart Drawer & Dialogs
  const [mobileCartOpen, setMobileCartOpen] = useState(false);
  const [clearConfirmOpen, setClearConfirmOpen] = useState(false);
  const [checkoutConfirmOpen, setCheckoutConfirmOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState('');
  const [completedSale, setCompletedSale] = useState(null);
  const [receiptOpen, setReceiptOpen] = useState(false);

  const totals = calculateCartTotals(
    cart,
    Number(discountInput || 0),
    Number(taxInput || 0)
  );
  const totalUnits = cart.reduce((s, i) => s + Number(i.quantity || 0), 0);

  const resolvedPaidAmount =
    paymentStatus === 'paid'
      ? totals.totalPayable
      : paymentStatus === 'pending'
      ? 0
      : roundMoney(Number(partialPaidInput || 0));

  const resolvedOutstanding = Math.max(0, roundMoney(totals.totalPayable - resolvedPaidAmount));
  const cashTenderedNum =
    paymentMethod === 'cash' && cashTenderedInput !== ''
      ? roundMoney(Number(cashTenderedInput))
      : null;
  const changeDue =
    cashTenderedNum !== null && cashTenderedNum >= resolvedPaidAmount
      ? roundMoney(cashTenderedNum - resolvedPaidAmount)
      : 0;

  const fetchProducts = useCallback(async () => {
    if (abortRef.current) abortRef.current.abort();
    const controller = new AbortController();
    abortRef.current = controller;

    setProductsLoading(true);
    setProductsError('');
    try {
      const params = {
        forSale: 'true',
        limit: 24,
        sortBy: 'productName',
        sortOrder: 'asc',
      };
      if (debouncedSearch.trim()) params.search = debouncedSearch.trim();
      if (categoryId !== 'all') params.category = categoryId;

      const res = await productService.getProducts(params, controller.signal);
      if (res?.success && res.data) {
        setProducts(res.data.products || []);
      } else {
        setProductsError(res?.message || 'Failed to load products');
      }
    } catch (err) {
      if (err?.name !== 'CanceledError' && err?.name !== 'AbortError' && err?.code !== 'ERR_CANCELED') {
        setProductsError(err?.response?.data?.message || err?.message || 'Error loading products');
      }
    } finally {
      if (abortRef.current === controller) {
        setProductsLoading(false);
      }
    }
  }, [debouncedSearch, categoryId]);

  useEffect(() => {
    fetchProducts();
    return () => abortRef.current?.abort();
  }, [fetchProducts]);

  const fetchCategories = useCallback(async (q, signal) => {
    const res = await categoryService.getCategoryOptions({ search: q, limit: 25 }, signal);
    return (res?.data?.categories || []).map((c) => ({ _id: c._id, label: c.categoryName }));
  }, []);

  const addToCart = useCallback(
    (product) => {
      if (!product) return;
      if (product.status === 'archived' || product.isActive === false) {
        showToast('error', `'${product.productName}' is archived and cannot be sold.`);
        return;
      }
      if (Number(product.stockQuantity || 0) <= 0) {
        showToast('error', `'${product.productName}' is currently out of stock.`);
        return;
      }

      setCart((prev) => {
        const idx = prev.findIndex((item) => item.product === product._id);
        if (idx >= 0) {
          const existing = prev[idx];
          if (existing.quantity + 1 > product.stockQuantity) {
            showToast(
              'warning',
              `Only ${product.stockQuantity} ${product.unit || 'pcs'} available for '${product.productName}'.`
            );
            return prev;
          }
          const updated = [...prev];
          updated[idx] = { ...existing, quantity: existing.quantity + 1 };
          return updated;
        }
        return [
          ...prev,
          {
            product: product._id,
            productName: product.productName,
            sku: product.sku,
            unit: product.unit || 'pcs',
            sellingPrice: product.sellingPrice,
            availableStock: product.stockQuantity,
            quantity: 1,
          },
        ];
      });
    },
    [showToast]
  );

  const handleBarcodeSubmit = async (e) => {
    e.preventDefault();
    const code = barcodeInput.trim();
    if (!code || barcodeLoading) return;

    setBarcodeLoading(true);
    try {
      const res = await productService.getProducts({ search: code, limit: 10 });
      const list = res?.data?.products || [];
      const exact =
        list.find(
          (p) =>
            (p.barcode && p.barcode.toLowerCase() === code.toLowerCase()) ||
            (p.sku && p.sku.toLowerCase() === code.toLowerCase())
        ) || (list.length === 1 ? list[0] : null);

      if (!exact) {
        showToast('error', `No product found matching barcode/SKU "${code}".`);
      } else {
        addToCart(exact);
        setBarcodeInput('');
      }
    } catch (err) {
      showToast('error', err?.response?.data?.message || 'Barcode lookup failed.');
    } finally {
      setBarcodeLoading(false);
    }
  };

  const updateCartQuantity = (productId, nextQtyRaw) => {
    const qty = Number(nextQtyRaw);
    if (!Number.isFinite(qty) || qty <= 0) {
      setCart((prev) => prev.filter((item) => item.product !== productId));
      return;
    }
    setCart((prev) =>
      prev.map((item) => {
        if (item.product !== productId) return item;
        if (qty > item.availableStock) {
          showToast(
            'warning',
            `Cannot exceed available stock (${item.availableStock} ${item.unit}).`
          );
          return { ...item, quantity: item.availableStock };
        }
        return { ...item, quantity: qty };
      })
    );
  };

  const validateCheckout = useCallback(() => {
    if (cart.length === 0) {
      return 'Add at least one item to the cart before checking out.';
    }
    const disc = Number(discountInput || 0);
    const tax = Number(taxInput || 0);
    if (!Number.isFinite(disc) || disc < 0) {
      return 'Discount must be a valid non-negative amount.';
    }
    if (disc > totals.grossAmount) {
      return 'Discount cannot exceed gross cart subtotal.';
    }
    if (!Number.isFinite(tax) || tax < 0) {
      return 'Tax must be a valid non-negative amount.';
    }
    if (paymentStatus === 'partial') {
      if (
        !Number.isFinite(resolvedPaidAmount) ||
        resolvedPaidAmount <= 0 ||
        resolvedPaidAmount >= totals.totalPayable
      ) {
        return 'Partial payment amount must be greater than 0 and less than total payable.';
      }
    }
    if (paymentMethod === 'cash' && cashTenderedInput !== '') {
      if (
        !Number.isFinite(Number(cashTenderedInput)) ||
        Number(cashTenderedInput) < resolvedPaidAmount
      ) {
        return 'Cash tendered cannot be less than the paid amount.';
      }
    }
    return '';
  }, [
    cart.length,
    discountInput,
    taxInput,
    totals.grossAmount,
    totals.totalPayable,
    paymentStatus,
    resolvedPaidAmount,
    paymentMethod,
    cashTenderedInput,
  ]);

  const handleOpenCheckoutConfirm = useCallback(() => {
    const err = validateCheckout();
    if (err) {
      setSubmitError(err);
      showToast('error', err);
      return;
    }
    setSubmitError('');
    setCheckoutConfirmOpen(true);
  }, [validateCheckout, showToast]);

  useEffect(() => {
    const onKeyDown = (e) => {
      if (e.key === 'F2') {
        e.preventDefault();
        searchInputRef.current?.focus();
      } else if (e.key === 'F4') {
        e.preventDefault();
        barcodeInputRef.current?.focus();
      } else if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
        if (!checkoutConfirmOpen && !completedSale && cart.length > 0) {
          e.preventDefault();
          handleOpenCheckoutConfirm();
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [checkoutConfirmOpen, completedSale, cart.length, handleOpenCheckoutConfirm]);

  const handleCompleteSale = async () => {
    const err = validateCheckout();
    if (err) {
      setSubmitError(err);
      return;
    }
    if (submitting) return;

    setSubmitting(true);
    setSubmitError('');
    try {
      const payload = {
        items: cart.map((c) => ({ product: c.product, quantity: c.quantity })),
        customerName: customerName.trim(),
        customerPhone: customerPhone.trim(),
        notes: notes.trim(),
        discountAmount: roundMoney(Number(discountInput || 0)),
        taxAmount: roundMoney(Number(taxInput || 0)),
        paymentMethod,
        paymentStatus,
        paidAmount: resolvedPaidAmount,
        ...(cashTenderedNum !== null ? { cashTendered: cashTenderedNum } : {}),
        idempotencyKey: idempotencyKeyRef.current,
      };

      const res = await saleService.createSale(payload);
      if (res?.success && res.data?.sale) {
        setCompletedSale(res.data.sale);
        setCheckoutConfirmOpen(false);
        setMobileCartOpen(false);
        setCart([]);
        setCustomerName('');
        setCustomerPhone('');
        setNotes('');
        setDiscountInput('0');
        setTaxInput('0');
        setPaymentStatus('paid');
        setPartialPaidInput('');
        setCashTenderedInput('');
        idempotencyKeyRef.current = createIdempotencyKey();
        fetchProducts();
        showToast('success', `Sale ${res.data.sale.invoiceNumber} completed!`);
      } else {
        setSubmitError(res?.message || 'Failed to complete sale.');
      }
    } catch (errRes) {
      const msg =
        errRes?.response?.data?.message ||
        errRes?.message ||
        'Network error while completing sale. Retry safely without duplicating.';
      setSubmitError(msg);
      showToast('error', msg);
    } finally {
      setSubmitting(false);
    }
  };

  const renderBillingPanel = () => (
    <div className="flex flex-col h-full bg-surface">
      <div className="px-4 py-3 border-b border-border flex items-center justify-between bg-muted/30 shrink-0">
        <div className="flex items-center gap-2">
          <ShoppingCart className="h-4 w-4 text-primary" aria-hidden="true" />
          <h2 className="text-sm font-semibold text-foreground">
            Current Bill · {cart.length} {cart.length === 1 ? 'item' : 'items'} ({totalUnits}{' '}
            {totalUnits === 1 ? 'unit' : 'units'})
          </h2>
        </div>
        {cart.length > 0 && (
          <button
            type="button"
            onClick={() => setClearConfirmOpen(true)}
            className="text-xs text-destructive hover:underline cursor-pointer"
          >
            Clear
          </button>
        )}
      </div>

      <div className="flex-1 overflow-y-auto p-4 space-y-3.5">
        {submitError && (
          <InlineAlert variant="error" title="Checkout validation">
            {submitError}
          </InlineAlert>
        )}

        {cart.length === 0 ? (
          <div className="py-10 text-center text-xs text-muted-foreground space-y-2 border border-dashed border-border rounded-lg">
            <Package className="h-6 w-6 mx-auto opacity-50" aria-hidden="true" />
            <p>Your cart is empty. Select a product or scan a barcode to start billing.</p>
          </div>
        ) : (
          <div className="divide-y divide-border">
            {cart.map((item) => {
              const lineTotal = roundMoney(item.sellingPrice * item.quantity);
              return (
                <div key={item.product} className="py-2.5 flex items-center justify-between gap-2">
                  <div className="min-w-0 flex-1">
                    <p className="text-xs font-semibold text-foreground leading-snug">
                      {item.productName}
                    </p>
                    <p className="text-[11px] text-muted-foreground tabular-nums">
                      {formatCurrency(item.sellingPrice, true)} / {item.unit} · Stock:{' '}
                      {item.availableStock}
                    </p>
                  </div>

                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      aria-label={`Decrease quantity of ${item.productName}`}
                      onClick={() => updateCartQuantity(item.product, item.quantity - 1)}
                      className="h-7 w-7 rounded border border-border flex items-center justify-center hover:bg-muted cursor-pointer"
                    >
                      <Minus className="h-3 w-3" />
                    </button>
                    <input
                      type="number"
                      min="1"
                      max={item.availableStock}
                      aria-label={`Quantity for ${item.productName}`}
                      value={item.quantity}
                      onChange={(e) => updateCartQuantity(item.product, e.target.value)}
                      className="w-11 h-7 text-center text-xs font-semibold border border-input rounded bg-surface text-foreground tabular-nums"
                    />
                    <button
                      type="button"
                      aria-label={`Increase quantity of ${item.productName}`}
                      onClick={() => updateCartQuantity(item.product, item.quantity + 1)}
                      className="h-7 w-7 rounded border border-border flex items-center justify-center hover:bg-muted cursor-pointer"
                    >
                      <Plus className="h-3 w-3" />
                    </button>
                    <span className="w-20 text-right text-xs font-semibold text-foreground tabular-nums">
                      {formatCurrency(lineTotal, true)}
                    </span>
                    <button
                      type="button"
                      aria-label={`Remove ${item.productName}`}
                      onClick={() => updateCartQuantity(item.product, 0)}
                      className="p-1 text-muted-foreground hover:text-destructive cursor-pointer"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {/* Collapsible Optional Customer Info */}
        <div className="border-t border-border pt-2.5">
          <button
            type="button"
            aria-expanded={customerOpen}
            onClick={() => setCustomerOpen((prev) => !prev)}
            className="w-full flex items-center justify-between text-xs font-medium text-muted-foreground hover:text-foreground cursor-pointer py-1"
          >
            <span>
              Customer Details (Optional)
              {customerName.trim() ? `: ${customerName.trim()}` : ''}
            </span>
            {customerOpen ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
          </button>
          {customerOpen && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-2">
              <Input
                label="Customer Name"
                placeholder="Walk-in customer"
                value={customerName}
                onChange={(e) => setCustomerName(e.target.value)}
              />
              <Input
                label="Phone"
                placeholder="+91 ..."
                value={customerPhone}
                onChange={(e) => setCustomerPhone(e.target.value)}
              />
            </div>
          )}
        </div>

        {/* Discount, Tax & Payment */}
        <div className="grid grid-cols-2 gap-2.5 pt-2 border-t border-border">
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
              { value: 'cash', label: 'Cash' },
              { value: 'upi', label: 'UPI' },
              { value: 'card', label: 'Card' },
              { value: 'bank_transfer', label: 'Bank Transfer' },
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
            min="0.01"
            step="0.01"
            required
            placeholder="Enter amount collected now"
            value={partialPaidInput}
            onChange={(e) => setPartialPaidInput(e.target.value)}
          />
        )}

        {paymentMethod === 'cash' && paymentStatus !== 'pending' && (
          <Input
            label="Cash Tendered (₹)"
            type="number"
            min="0"
            step="0.01"
            placeholder={`At least ${resolvedPaidAmount}`}
            value={cashTenderedInput}
            onChange={(e) => setCashTenderedInput(e.target.value)}
          />
        )}
      </div>

      {/* Persistent Checkout Footer */}
      <div className="p-4 border-t border-border bg-muted/20 space-y-2.5 shrink-0">
        <div className="space-y-1 text-xs tabular-nums">
          <div className="flex justify-between text-muted-foreground">
            <span>Gross Subtotal · Net (Excl. Tax)</span>
            <span>
              {formatCurrency(totals.grossAmount, true)} · {formatCurrency(totals.netSales, true)}
            </span>
          </div>
          {(totals.discountAmount > 0 || totals.taxAmount > 0) && (
            <div className="flex justify-between text-muted-foreground">
              <span>Discount / Tax</span>
              <span>
                -{formatCurrency(totals.discountAmount, true)} / +{formatCurrency(totals.taxAmount, true)}
              </span>
            </div>
          )}
          <div className="flex justify-between items-baseline pt-1 border-t border-border">
            <span className="text-xs font-medium text-muted-foreground">Total Payable</span>
            <span className="text-xl font-semibold text-foreground">
              {formatCurrency(totals.totalPayable, true)}
            </span>
          </div>
          {paymentMethod === 'cash' && cashTenderedNum !== null && (
            <div className="flex justify-between font-semibold text-[var(--iq-success)]">
              <span>Change Due</span>
              <span>{formatCurrency(changeDue, true)}</span>
            </div>
          )}
        </div>

        <Button
          type="button"
          className="w-full h-10"
          disabled={cart.length === 0 || submitting}
          isLoading={submitting}
          onClick={handleOpenCheckoutConfirm}
        >
          Complete Sale · {formatCurrency(totals.totalPayable, true)}
        </Button>
      </div>
    </div>
  );

  return (
    <div className="space-y-4 pb-20 lg:pb-0">
      <PageHeader
        title="Point of Sale"
        description="Fast retail checkout with barcode scanning and real-time inventory updates."
        status={
          <span className="hidden md:inline-flex items-center gap-1.5 text-xs text-muted-foreground">
            <Keyboard className="h-3.5 w-3.5" aria-hidden="true" />
            <span>F2 Search · F4 Barcode · Ctrl+Enter Checkout</span>
          </span>
        }
        action={
          <Link to="/sales">
            <Button type="button" variant="secondary" size="sm">
              <span>Sales History</span>
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </Button>
          </Link>
        }
      />

      {completedSale && (
        <div
          role="status"
          className="rounded-lg border border-[var(--iq-success-border)] bg-[var(--iq-success-bg)] p-3.5 flex flex-col md:flex-row md:items-center justify-between gap-3"
        >
          <div className="flex items-start gap-3">
            <CheckCircle2 className="h-5 w-5 text-[var(--iq-success)] shrink-0 mt-0.5" />
            <div className="text-xs space-y-0.5">
              <p className="text-sm font-semibold text-foreground">
                Sale Completed — {completedSale.invoiceNumber}
              </p>
              <p className="text-muted-foreground tabular-nums">
                Total: <strong>{formatCurrency(completedSale.totalAmount, true)}</strong> · Paid:{' '}
                <strong>
                  {formatCurrency(completedSale.paidAmount ?? completedSale.totalAmount, true)}
                </strong>
                {Number(completedSale.changeDue || 0) > 0 &&
                  ` · Change Due: ${formatCurrency(completedSale.changeDue, true)}`}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Button type="button" size="sm" onClick={() => setReceiptOpen(true)}>
              <Printer className="h-3.5 w-3.5" aria-hidden="true" />
              <span>View / Print Receipt</span>
            </Button>
            <Button
              type="button"
              size="sm"
              variant="secondary"
              onClick={() => setCompletedSale(null)}
            >
              Start New Sale
            </Button>
          </div>
        </div>
      )}

      {/* Desktop 60% / 40% Independent Split Workspace */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
        {/* Left Section (~60%): Independently Scrollable Catalog */}
        <div className="lg:col-span-7 flex flex-col gap-3 lg:h-[calc(100vh-11rem)]">
          <div className="rounded-lg border border-border bg-surface p-3 space-y-2.5 shadow-[var(--iq-shadow-xs)] shrink-0">
            <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5">
              <div className="sm:col-span-6 relative">
                <Search
                  className="h-4 w-4 text-muted-foreground absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                  aria-hidden="true"
                />
                <input
                  ref={searchInputRef}
                  type="search"
                  aria-label="Search POS products"
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  placeholder="Search product name or SKU (F2)..."
                  className="w-full h-9 pl-9 pr-3 rounded-md border border-input bg-surface text-sm text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-ring"
                />
              </div>

              <div className="sm:col-span-4">
                <SearchableSelect
                  value={categoryId}
                  selectedOption={selectedCategoryObj}
                  onChange={(val, opt) => {
                    setCategoryId(val || 'all');
                    setSelectedCategoryObj(opt);
                  }}
                  fetchOptions={fetchCategories}
                  allowAll
                  allLabel="All Categories"
                  placeholder="All Categories"
                  searchPlaceholder="Filter categories..."
                />
              </div>

              <div className="sm:col-span-2 flex items-center justify-end gap-1">
                <button
                  type="button"
                  aria-label="Grid view"
                  aria-pressed={viewMode === 'grid'}
                  onClick={() => setViewMode('grid')}
                  className={`p-2 rounded-md border cursor-pointer ${
                    viewMode === 'grid'
                      ? 'bg-accent border-primary/40 text-accent-foreground'
                      : 'bg-surface border-border text-muted-foreground hover:text-foreground'
                  }`}
                >
                  <LayoutGrid className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  aria-label="List view"
                  aria-pressed={viewMode === 'list'}
                  onClick={() => setViewMode('list')}
                  className={`p-2 rounded-md border cursor-pointer ${
                    viewMode === 'list'
                      ? 'bg-accent border-primary/40 text-accent-foreground'
                      : 'bg-surface border-border text-muted-foreground hover:text-foreground'
                  }`}
                >
                  <List className="h-4 w-4" />
                </button>
              </div>
            </div>

            <form onSubmit={handleBarcodeSubmit} className="flex gap-2">
              <div className="relative flex-1">
                <Barcode
                  className="h-4 w-4 text-muted-foreground absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                  aria-hidden="true"
                />
                <input
                  ref={barcodeInputRef}
                  type="text"
                  aria-label="Scan or enter barcode"
                  value={barcodeInput}
                  onChange={(e) => setBarcodeInput(e.target.value)}
                  placeholder="Scan barcode or enter exact SKU and press Enter (F4)..."
                  className="w-full h-9 pl-9 pr-3 rounded-md border border-input bg-surface text-sm font-mono text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-ring"
                />
              </div>
              <Button type="submit" variant="secondary" size="sm" isLoading={barcodeLoading}>
                Scan / Add
              </Button>
            </form>
          </div>

          <div className="flex-1 lg:overflow-y-auto pr-0.5">
            {productsError ? (
              <ErrorCard
                title="Failed to load catalog"
                message={productsError}
                onRetry={fetchProducts}
              />
            ) : productsLoading && products.length === 0 ? (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {Array.from({ length: 6 }).map((_, i) => (
                  <div
                    key={i}
                    className="h-24 rounded-lg border border-border bg-surface animate-pulse"
                  />
                ))}
              </div>
            ) : products.length === 0 ? (
              <div className="rounded-lg border border-border bg-surface p-8">
                <EmptyState
                  title="No sellable products found"
                  description="Try clearing your search or selecting another category."
                />
              </div>
            ) : viewMode === 'list' ? (
              <div className="rounded-lg border border-border bg-surface divide-y divide-border">
                {products.map((prod) => {
                  const outOfStock = Number(prod.stockQuantity || 0) <= 0;
                  const lowStock = !outOfStock && prod.stockQuantity <= prod.minimumStock;
                  return (
                    <div
                      key={prod._id}
                      className="px-3.5 py-2.5 flex items-center justify-between gap-3 hover:bg-surface-hover transition-colors"
                    >
                      <div className="min-w-0">
                        <p className="text-sm font-medium text-foreground truncate">
                          {prod.productName}
                        </p>
                        <p className="text-[11px] text-muted-foreground font-mono">
                          {prod.sku} · Stock: {prod.stockQuantity} {prod.unit || 'pcs'}
                        </p>
                      </div>
                      <div className="flex items-center gap-3 shrink-0">
                        <StatusBadge
                          status={
                            outOfStock ? 'out_of_stock' : lowStock ? 'low_stock' : 'in_stock'
                          }
                        />
                        <span className="text-sm font-semibold text-foreground tabular-nums w-24 text-right">
                          {formatCurrency(prod.sellingPrice, true)}
                        </span>
                        <Button
                          type="button"
                          size="sm"
                          disabled={outOfStock}
                          onClick={() => addToCart(prod)}
                          aria-label={`Add ${prod.productName} to cart`}
                        >
                          <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>Add</span>
                        </Button>
                      </div>
                    </div>
                  );
                })}
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {products.map((prod) => {
                  const outOfStock = Number(prod.stockQuantity || 0) <= 0;
                  const lowStock = !outOfStock && prod.stockQuantity <= prod.minimumStock;
                  return (
                    <div
                      key={prod._id}
                      className="rounded-lg border border-border bg-surface p-3 flex flex-col justify-between gap-2.5 shadow-[var(--iq-shadow-xs)] hover:border-primary/40 transition-colors"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <p className="text-[13.5px] font-semibold text-foreground leading-snug">
                            {prod.productName}
                          </p>
                          <p className="text-[11px] text-muted-foreground font-mono mt-0.5">
                            {prod.sku}
                            {prod.category?.categoryName ? ` · ${prod.category.categoryName}` : ''}
                          </p>
                        </div>
                        <StatusBadge
                          status={
                            outOfStock ? 'out_of_stock' : lowStock ? 'low_stock' : 'in_stock'
                          }
                        />
                      </div>

                      <div className="flex items-center justify-between gap-2 pt-2 border-t border-border">
                        <div>
                          <p className="text-base font-semibold text-foreground tabular-nums">
                            {formatCurrency(prod.sellingPrice, true)}
                          </p>
                          <p className="text-[11px] text-muted-foreground tabular-nums">
                            Stock: {prod.stockQuantity} {prod.unit || 'pcs'}
                          </p>
                        </div>
                        <Button
                          type="button"
                          size="sm"
                          disabled={outOfStock}
                          onClick={() => addToCart(prod)}
                          aria-label={`Add ${prod.productName} to cart`}
                        >
                          <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>Add</span>
                        </Button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>

        {/* Right Section (~40%): Desktop Persistent Billing Panel */}
        <div className="hidden lg:block lg:col-span-5 lg:h-[calc(100vh-11rem)] rounded-lg border border-border overflow-hidden shadow-[var(--iq-shadow-xs)]">
          {renderBillingPanel()}
        </div>
      </div>

      {/* Persistent Mobile Bottom Bar */}
      <div className="lg:hidden fixed bottom-0 inset-x-0 z-30 border-t border-border bg-surface px-4 py-2.5 flex items-center justify-between gap-3 shadow-[var(--iq-shadow-md)] pb-[max(0.625rem,env(safe-area-inset-bottom))]">
        <div className="min-w-0">
          <p className="text-[11px] text-muted-foreground tabular-nums">
            {cart.length} {cart.length === 1 ? 'item' : 'items'} ({totalUnits} units)
          </p>
          <p className="text-base font-semibold text-foreground tabular-nums">
            {formatCurrency(totals.totalPayable, true)}
          </p>
        </div>
        <Button
          type="button"
          size="sm"
          className="h-9 px-4"
          onClick={() => setMobileCartOpen(true)}
        >
          <ShoppingCart className="h-4 w-4" aria-hidden="true" />
          <span>View Cart</span>
        </Button>
      </div>

      {/* Mobile Cart Sheet / Drawer */}
      <Drawer
        isOpen={mobileCartOpen}
        onClose={() => setMobileCartOpen(false)}
        size="md"
        title="Cart & Checkout"
        description={`${cart.length} items · ${totalUnits} units`}
      >
        <div className="-mx-6 -my-5 h-[calc(100vh-6rem)]">{renderBillingPanel()}</div>
      </Drawer>

      {/* Clear Cart Confirmation */}
      <ConfirmDialog
        isOpen={clearConfirmOpen}
        onClose={() => setClearConfirmOpen(false)}
        onConfirm={() => {
          setCart([]);
          setClearConfirmOpen(false);
          idempotencyKeyRef.current = createIdempotencyKey();
        }}
        variant="danger"
        confirmText="Clear Cart"
        title="Clear current POS cart?"
        message="This removes all items from the current bill."
      />

      {/* Explicit Checkout Confirmation Dialog */}
      <Dialog
        isOpen={checkoutConfirmOpen}
        onClose={() => setCheckoutConfirmOpen(false)}
        size="sm"
        title="Confirm Sale Checkout"
        description="Verify totals and payment details before committing transaction."
        footer={
          <>
            <Button
              type="button"
              variant="secondary"
              onClick={() => setCheckoutConfirmOpen(false)}
              disabled={submitting}
            >
              Back
            </Button>
            <Button
              type="button"
              onClick={handleCompleteSale}
              isLoading={submitting}
              disabled={submitting}
            >
              Confirm &amp; Complete Sale
            </Button>
          </>
        }
      >
        <div className="space-y-3 text-xs tabular-nums">
          {submitError && (
            <InlineAlert variant="error" title="Checkout error">
              {submitError}
            </InlineAlert>
          )}
          <div className="p-3 rounded-lg border border-border bg-muted/20 space-y-1.5">
            <div className="flex justify-between">
              <span className="text-muted-foreground">Customer:</span>
              <span className="font-medium text-foreground">{customerName.trim() || 'Walk-in'}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-muted-foreground">Items / Units:</span>
              <span className="font-medium text-foreground">
                {cart.length} / {totalUnits}
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-muted-foreground">Payment:</span>
              <span className="font-medium text-foreground uppercase">
                {paymentMethod} · {paymentStatus}
              </span>
            </div>
            <div className="flex justify-between text-sm font-bold text-foreground pt-1.5 border-t border-border">
              <span>Total Payable:</span>
              <span>{formatCurrency(totals.totalPayable, true)}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-muted-foreground">Paid Amount:</span>
              <span className="font-semibold text-[var(--iq-success)]">
                {formatCurrency(resolvedPaidAmount, true)}
              </span>
            </div>
            {resolvedOutstanding > 0 && (
              <div className="flex justify-between">
                <span className="text-muted-foreground">Outstanding Balance:</span>
                <span className="font-semibold text-[var(--iq-warning)]">
                  {formatCurrency(resolvedOutstanding, true)}
                </span>
              </div>
            )}
            {changeDue > 0 && (
              <div className="flex justify-between">
                <span className="text-muted-foreground">Change Due:</span>
                <span className="font-semibold text-foreground">
                  {formatCurrency(changeDue, true)}
                </span>
              </div>
            )}
          </div>
        </div>
      </Dialog>

      <ReceiptModal
        isOpen={receiptOpen}
        onClose={() => setReceiptOpen(false)}
        sale={completedSale}
      />
    </div>
  );
}

export default POSPage;
