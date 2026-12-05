import React, { useState, useEffect, useCallback, useRef, useMemo, Suspense, lazy } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowLeft,
  Barcode,
  ShoppingCart,
  Trash2,
  Plus,
  CheckCircle2,
  LayoutGrid,
  List,
  Receipt,
  User,
  ChevronDown,
  ChevronUp,
} from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { SearchInput } from '@/components/ui/SearchInput';
import { CurrencyInput } from '@/components/ui/NumberInput';
import { SegmentedControl } from '@/components/ui/SegmentedControl';
import { QuantityControl } from '@/components/ui/QuantityControl';
import { TransactionSummary } from '@/components/ui/TransactionSummary';
import { Dialog, Drawer } from '@/components/ui/Dialog';
import { InlineAlert } from '@/components/ui/InlineAlert';
import { ConfirmDialog } from '@/components/common/ConfirmDialog';
import { SearchableSelect } from '@/components/common/SearchableSelect';
const ReceiptModal = lazy(() =>
  import('@/components/sales/ReceiptModal').then((m) => ({ default: m.ReceiptModal }))
);
import { ThemeSwitcher } from '@/components/layout/ThemeSwitcher';
import { useDebounce } from '@/hooks/useDebounce';
import { useBusinessIdentity } from '@/hooks/useBusinessIdentity';
import { useToast } from '@/context/ToastContext';
import productService from '@/services/productService';
import categoryService from '@/services/categoryService';
import saleService from '@/services/saleService';
import { formatCurrency, pluralize } from '@/utils/formatters';
import { calculateCartTotals, createIdempotencyKey, roundMoney } from '@/utils/money';

const CART_STORAGE_KEY = 'inventiq_pos_cart_v2';

const PAYMENT_METHODS = [
  { value: 'cash', label: 'Cash' },
  { value: 'upi', label: 'UPI' },
  { value: 'card', label: 'Card' },
  { value: 'bank_transfer', label: 'Bank' },
];

const PAYMENT_STATUSES = [
  { value: 'paid', label: 'Paid' },
  { value: 'partial', label: 'Partial' },
  { value: 'pending', label: 'Pending' },
];

function loadSavedCart() {
  try {
    const raw = sessionStorage.getItem(CART_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function POSPage() {
  const { showToast } = useToast();
  const { businessName } = useBusinessIdentity();
  const searchInputRef = useRef(null);
  const barcodeInputRef = useRef(null);
  const idempotencyKeyRef = useRef(createIdempotencyKey());
  const abortRef = useRef(null);

  const [products, setProducts] = useState([]);
  const [loadingProducts, setLoadingProducts] = useState(true);
  const [search, setSearch] = useState('');
  const debouncedSearch = useDebounce(search, 220);
  const [categoryFilter, setCategoryFilter] = useState('all');
  const [selectedCategoryObj, setSelectedCategoryObj] = useState(null);
  const [catalogView, setCatalogView] = useState('grid');
  const [barcodeInput, setBarcodeInput] = useState('');
  const [barcodeLoading, setBarcodeLoading] = useState(false);

  const [cart, setCart] = useState(loadSavedCart);
  const [customerName, setCustomerName] = useState('');
  const [customerPhone, setCustomerPhone] = useState('');
  const [showCustomerFields, setShowCustomerFields] = useState(false);
  const [discountAmount, setDiscountAmount] = useState('0');
  const [taxAmount, setTaxAmount] = useState('0');
  const [paymentMethod, setPaymentMethod] = useState('cash');
  const [paymentStatus, setPaymentStatus] = useState('paid');
  const [paidAmountInput, setPaidAmountInput] = useState('');
  const [cashTendered, setCashTendered] = useState('');
  const [notes, setNotes] = useState('');

  const [mobileCartOpen, setMobileCartOpen] = useState(false);
  const [confirmClearOpen, setConfirmClearOpen] = useState(false);
  const [checkoutConfirmOpen, setCheckoutConfirmOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [checkoutError, setCheckoutError] = useState('');
  const [completedSale, setCompletedSale] = useState(null);
  const [receiptSaleId, setReceiptSaleId] = useState(null);

  useEffect(() => {
    try {
      sessionStorage.setItem(CART_STORAGE_KEY, JSON.stringify(cart));
    } catch {
      // Ignore storage quota issues
    }
  }, [cart]);

  const fetchProducts = useCallback(async () => {
    if (abortRef.current) abortRef.current.abort();
    const controller = new AbortController();
    abortRef.current = controller;
    setLoadingProducts(true);

    try {
      const params = { forSale: 'true', limit: 36, sortBy: 'productName', sortOrder: 'asc' };
      if (debouncedSearch.trim()) params.search = debouncedSearch.trim();
      if (categoryFilter && categoryFilter !== 'all') params.category = categoryFilter;

      const res = await productService.getProducts(params, controller.signal);
      if (res?.success && res.data) {
        setProducts(res.data.products || []);
      }
    } catch (err) {
      if (err?.name !== 'CanceledError' && err?.code !== 'ERR_CANCELED') {
        showToast({ title: 'Catalog error', message: 'Failed to load products.', variant: 'error' });
      }
    } finally {
      if (abortRef.current === controller) setLoadingProducts(false);
    }
  }, [debouncedSearch, categoryFilter, showToast]);

  useEffect(() => {
    fetchProducts();
    return () => abortRef.current?.abort();
  }, [fetchProducts]);

  const fetchCategoryOptions = useCallback(async (q, signal) => {
    const res = await categoryService.getCategoryOptions({ search: q, limit: 25 }, signal);
    return (res?.data?.categories || []).map((c) => ({ _id: c._id, label: c.categoryName }));
  }, []);

  const totals = useMemo(() => {
    return calculateCartTotals(
      cart.map((item) => ({ quantity: item.quantity, unitPrice: item.unitPrice })),
      discountAmount,
      taxAmount
    );
  }, [cart, discountAmount, taxAmount]);

  const totalUnits = useMemo(
    () => cart.reduce((sum, item) => sum + Number(item.quantity || 0), 0),
    [cart]
  );

  const effectivePaidAmount = useMemo(() => {
    if (paymentStatus === 'pending') return 0;
    if (paymentStatus === 'paid') {
      if (paymentMethod === 'cash') {
        const tendered = Number(cashTendered);
        return cashTendered !== '' && Number.isFinite(tendered)
          ? Math.min(roundMoney(tendered), totals.totalAmount)
          : 0;
      }
      return totals.totalAmount;
    }
    return roundMoney(Math.max(0, Number(paidAmountInput || 0)));
  }, [paymentStatus, paymentMethod, cashTendered, paidAmountInput, totals.totalAmount]);

  const balanceDue = useMemo(
    () => roundMoney(Math.max(0, totals.totalAmount - effectivePaidAmount)),
    [totals.totalAmount, effectivePaidAmount]
  );

  const changeDue = useMemo(() => {
    if (paymentMethod !== 'cash' || paymentStatus !== 'paid') return 0;
    const tendered = Number(cashTendered);
    if (cashTendered === '' || !Number.isFinite(tendered)) return 0;
    return roundMoney(Math.max(0, tendered - totals.totalAmount));
  }, [paymentMethod, paymentStatus, cashTendered, totals.totalAmount]);

  const addProductToCart = useCallback(
    (product) => {
      if (!product || product.status === 'archived' || product.isActive === false) {
        showToast({ title: 'Unavailable', message: 'Archived products cannot be sold.', variant: 'warning' });
        return;
      }
      const stock = Number(product.stockQuantity || 0);
      if (stock <= 0) {
        showToast({ title: 'Out of stock', message: `${product.productName} has 0 stock remaining.`, variant: 'warning' });
        return;
      }

      setCart((prev) => {
        const existing = prev.find((i) => i.productId === product._id);
        if (existing) {
          if (existing.quantity + 1 > stock) {
            showToast({
              title: 'Stock limit reached',
              message: `Only ${stock} ${product.unit || 'pcs'} available for ${product.productName}.`,
              variant: 'warning',
            });
            return prev;
          }
          return prev.map((i) =>
            i.productId === product._id ? { ...i, quantity: i.quantity + 1 } : i
          );
        }
        return [
          ...prev,
          {
            productId: product._id,
            productName: product.productName,
            sku: product.sku,
            unit: product.unit || 'pcs',
            unitPrice: Number(product.sellingPrice || 0),
            availableStock: stock,
            quantity: 1,
          },
        ];
      });
    },
    [showToast]
  );

  const updateCartQty = (productId, nextQty) => {
    const qty = Math.floor(Number(nextQty));
    if (!Number.isFinite(qty) || qty <= 0) {
      setCart((prev) => prev.filter((i) => i.productId !== productId));
      return;
    }
    setCart((prev) =>
      prev.map((item) => {
        if (item.productId !== productId) return item;
        if (qty > item.availableStock) {
          showToast({
            title: 'Stock limit reached',
            message: `Max available: ${item.availableStock} ${item.unit}`,
            variant: 'warning',
          });
          return { ...item, quantity: item.availableStock };
        }
        return { ...item, quantity: qty };
      })
    );
  };

  const removeFromCart = (productId) => {
    setCart((prev) => prev.filter((i) => i.productId !== productId));
  };

  const handleBarcodeSubmit = async (e) => {
    e.preventDefault();
    const code = barcodeInput.trim();
    if (!code) return;
    setBarcodeLoading(true);
    try {
      const res = await productService.getProducts({ forSale: 'true', search: code, limit: 10 });
      const list = res?.data?.products || [];
      const exact = list.find(
        (p) =>
          (p.barcode && p.barcode.toLowerCase() === code.toLowerCase()) ||
          (p.sku && p.sku.toLowerCase() === code.toLowerCase())
      );
      const match = exact || (list.length === 1 ? list[0] : null);
      if (!match) {
        showToast({ title: 'Barcode not found', message: `No active product matched "${code}".`, variant: 'warning' });
      } else {
        addProductToCart(match);
        setBarcodeInput('');
      }
    } catch {
      showToast({ title: 'Scan error', message: 'Failed to look up barcode.', variant: 'error' });
    } finally {
      setBarcodeLoading(false);
    }
  };

  const validateCheckout = () => {
    if (cart.length === 0) {
      setCheckoutError('Add at least one product to the cart.');
      return false;
    }
    if (totals.discountAmount > totals.subtotal) {
      setCheckoutError('Discount cannot exceed subtotal.');
      return false;
    }
    if (paymentStatus === 'paid' && paymentMethod === 'cash') {
      const tendered = Number(cashTendered);
      if (cashTendered === '' || !Number.isFinite(tendered)) {
        setCheckoutError('Enter cash tendered or select Exact Cash before completing sale.');
        return false;
      }
      if (roundMoney(tendered) < totals.totalAmount) {
        setCheckoutError('Cash tendered is less than the total payable amount.');
        return false;
      }
    }
    if (paymentStatus === 'partial') {
      const paid = Number(paidAmountInput || 0);
      if (!Number.isFinite(paid) || paid <= 0 || paid >= totals.totalAmount) {
        setCheckoutError('Partial payment must be greater than 0 and less than total payable.');
        return false;
      }
    }
    setCheckoutError('');
    return true;
  };

  const openCheckoutConfirm = useCallback(() => {
    if (validateCheckout()) {
      setCheckoutConfirmOpen(true);
    }
  }, [cart, totals, paymentStatus, paymentMethod, cashTendered, paidAmountInput]);

  // Terminal keyboard shortcuts: F2 or / search, F4 barcode, Ctrl/Cmd+Enter checkout
  useEffect(() => {
    const handleKeys = (e) => {
      const tag = e.target?.tagName?.toLowerCase();
      const isTextInput = tag === 'input' || tag === 'textarea' || tag === 'select';
      if (e.key === 'F2' || (e.key === '/' && !isTextInput && !e.ctrlKey && !e.metaKey)) {
        e.preventDefault();
        searchInputRef.current?.focus();
      } else if (e.key === 'F4') {
        e.preventDefault();
        barcodeInputRef.current?.focus();
      } else if ((e.ctrlKey || e.metaKey) && e.key === 'Enter' && cart.length > 0 && !checkoutConfirmOpen) {
        e.preventDefault();
        openCheckoutConfirm();
      }
    };
    window.addEventListener('keydown', handleKeys);
    return () => window.removeEventListener('keydown', handleKeys);
  }, [cart.length, checkoutConfirmOpen, openCheckoutConfirm]);

  const handleCompleteSale = async () => {
    if (!validateCheckout()) return;
    setSubmitting(true);
    setCheckoutError('');

    try {
      const payload = {
        customerName: customerName.trim() || 'Walk-in Customer',
        customerPhone: customerPhone.trim(),
        items: cart.map((item) => ({
          product: item.productId,
          quantity: item.quantity,
        })),
        discountAmount: totals.discountAmount,
        taxAmount: totals.taxAmount,
        paymentMethod,
        paymentStatus,
        paidAmount:
          paymentStatus === 'paid'
            ? totals.totalAmount
            : paymentStatus === 'pending'
            ? 0
            : roundMoney(Number(paidAmountInput || 0)),
        notes: notes.trim(),
      };

      const res = await saleService.createSale(payload, idempotencyKeyRef.current);
      if (res?.success && res.data?.sale) {
        const created = res.data.sale;
        setCompletedSale(created);
        setReceiptSaleId(created._id);
        setCheckoutConfirmOpen(false);
        setMobileCartOpen(false);
        setCart([]);
        setCustomerName('');
        setCustomerPhone('');
        setDiscountAmount('0');
        setTaxAmount('0');
        setPaidAmountInput('');
        setCashTendered('');
        setNotes('');
        idempotencyKeyRef.current = createIdempotencyKey();
        try {
          showToast({
            title: 'Sale completed',
            message: `Invoice ${created.invoiceNumber} recorded.`,
            variant: 'success',
          });
        } catch (toastErr) {
          console.error('Non-fatal toast error after sale commit:', toastErr);
        }
        try {
          await fetchProducts();
        } catch (refreshErr) {
          console.error('Non-fatal product refresh error after sale commit:', refreshErr);
        }
      }
    } catch (err) {
      setCheckoutError(err?.response?.data?.message || err?.message || 'Failed to complete sale.');
      setCheckoutConfirmOpen(false);
    } finally {
      setSubmitting(false);
    }
  };

  const resetCart = () => {
    setCart([]);
    setDiscountAmount('0');
    setTaxAmount('0');
    setPaidAmountInput('');
    setCashTendered('');
    setCheckoutError('');
    idempotencyKeyRef.current = createIdempotencyKey();
    setConfirmClearOpen(false);
  };

  const renderCartAndCheckout = () => (
    <div className="flex flex-col h-full bg-surface">
      {/* Cart Header */}
      <div className="px-4 py-3 border-b border-border flex items-center justify-between shrink-0">
        <div>
          <h2 className="text-sm font-semibold text-foreground">Current Sale</h2>
          <p className="text-[11.5px] text-muted-foreground tabular-nums">
            {cart.length} {cart.length === 1 ? 'item' : 'items'} · {totalUnits}{' '}
            {totalUnits === 1 ? 'unit' : 'units'}
          </p>
        </div>
        {cart.length > 0 && (
          <button
            type="button"
            onClick={() => setConfirmClearOpen(true)}
            className="text-xs font-medium text-destructive hover:underline cursor-pointer"
          >
            Clear
          </button>
        )}
      </div>

      {/* Collapsible Customer Strip */}
      <div className="border-b border-border bg-muted/25 px-4 py-2 shrink-0">
        <button
          type="button"
          onClick={() => setShowCustomerFields((prev) => !prev)}
          className="w-full flex items-center justify-between text-xs cursor-pointer"
        >
          <span className="inline-flex items-center gap-1.5 text-muted-foreground">
            <User className="h-3.5 w-3.5" aria-hidden="true" />
            <span>
              Customer:{' '}
              <strong className="text-foreground font-medium">
                {customerName.trim() || 'Walk-in Customer'}
              </strong>
            </span>
          </span>
          <span className="inline-flex items-center gap-1 text-primary font-medium">
            <span>{showCustomerFields ? 'Done' : 'Attach'}</span>
            {showCustomerFields ? (
              <ChevronUp className="h-3.5 w-3.5" aria-hidden="true" />
            ) : (
              <ChevronDown className="h-3.5 w-3.5" aria-hidden="true" />
            )}
          </span>
        </button>

        {showCustomerFields && (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 mt-2.5 pt-2.5 border-t border-border">
            <Input
              placeholder="Customer name"
              aria-label="Customer name"
              value={customerName}
              onChange={(e) => setCustomerName(e.target.value)}
            />
            <Input
              placeholder="Phone number"
              aria-label="Customer phone"
              value={customerPhone}
              onChange={(e) => setCustomerPhone(e.target.value)}
            />
          </div>
        )}
      </div>

      {/* Cart Line Items */}
      <div className="flex-1 overflow-y-auto px-4 divide-y divide-border min-h-0">
        {cart.length === 0 ? (
          <div className="h-full min-h-[160px] flex flex-col items-center justify-center text-center py-8">
            <ShoppingCart className="h-8 w-8 text-muted-foreground/50 mb-2" aria-hidden="true" />
            <p className="text-xs font-medium text-foreground">No items in current sale</p>
            <p className="text-[11.5px] text-muted-foreground mt-0.5">
              Select a product tile or scan a barcode to begin.
            </p>
          </div>
        ) : (
          cart.map((item) => (
            <div key={item.productId} className="py-2.5 flex items-center justify-between gap-2.5">
              <div className="min-w-0 flex-1">
                <p className="text-[13px] font-medium text-foreground truncate">{item.productName}</p>
                <p className="text-[11.5px] text-muted-foreground tabular-nums">
                  {formatCurrency(item.unitPrice)} each
                </p>
              </div>
              <QuantityControl
                value={item.quantity}
                min={1}
                max={item.availableStock}
                itemName={item.productName}
                onDecrement={() => updateCartQty(item.productId, item.quantity - 1)}
                onIncrement={() => updateCartQty(item.productId, item.quantity + 1)}
                onChange={(val) => updateCartQty(item.productId, val)}
              />
              <div className="w-20 text-right tabular-nums text-[13px] font-semibold text-foreground shrink-0">
                {formatCurrency(roundMoney(item.unitPrice * item.quantity))}
              </div>
              <button
                type="button"
                aria-label={`Remove ${item.productName}`}
                onClick={() => removeFromCart(item.productId)}
                className="p-1 rounded-[4px] text-muted-foreground hover:text-destructive hover:bg-[var(--iq-destructive-bg)] cursor-pointer"
              >
                <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            </div>
          ))
        )}
      </div>

      {/* Focused Checkout Stage */}
      <div className="border-t border-border bg-muted/20 p-4 space-y-3 shrink-0">
        {checkoutError && (
          <InlineAlert variant="error" title="Checkout validation">
            <p>{checkoutError}</p>
          </InlineAlert>
        )}

        <div className="grid grid-cols-2 gap-2">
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
          <SegmentedControl
            fullWidth
            size="sm"
            ariaLabel="Payment method"
            value={paymentMethod}
            onChange={setPaymentMethod}
            options={PAYMENT_METHODS}
          />
          <SegmentedControl
            fullWidth
            size="sm"
            ariaLabel="Payment status"
            value={paymentStatus}
            onChange={setPaymentStatus}
            options={PAYMENT_STATUSES}
          />
        </div>

        {paymentStatus === 'paid' && paymentMethod === 'cash' && (
          <div className="flex items-end gap-2">
            <CurrencyInput
              label="Cash Tendered"
              placeholder="Enter amount received"
              value={cashTendered}
              onChange={(e) => setCashTendered(e.target.value)}
            />
            <Button
              type="button"
              variant="outline"
              size="md"
              className="shrink-0"
              disabled={totals.totalAmount <= 0}
              onClick={() => setCashTendered(String(totals.totalAmount))}
            >
              Exact Cash
            </Button>
          </div>
        )}

        {paymentStatus === 'paid' && paymentMethod !== 'cash' && (
          <p className="text-[11px] text-muted-foreground leading-snug">
            Manual confirmation — records payment locally; no live payment gateway is connected.
          </p>
        )}

        {paymentStatus === 'partial' && (
          <CurrencyInput
            label="Amount Received Now"
            placeholder="0.00"
            value={paidAmountInput}
            onChange={(e) => setPaidAmountInput(e.target.value)}
          />
        )}

        <TransactionSummary
          rows={[
            { label: 'Subtotal', amount: totals.subtotal },
            ...(totals.discountAmount > 0
              ? [{ label: 'Discount', formatted: `-${formatCurrency(totals.discountAmount)}` }]
              : []),
            ...(totals.taxAmount > 0 ? [{ label: 'Tax', amount: totals.taxAmount }] : []),
            ...(paymentMethod === 'cash' && paymentStatus === 'paid' && cashTendered !== ''
              ? [{ label: 'Change Due', amount: changeDue, tone: 'positive' }]
              : []),
            ...(paymentStatus !== 'paid' && balanceDue > 0
              ? [{ label: 'Balance Due', amount: balanceDue, tone: 'warning' }]
              : []),
          ]}
          totalLabel="Total Payable"
          totalAmount={totals.totalAmount}
        />

        <Button
          type="button"
          variant="primary"
          size="lg"
          className="w-full tabular-nums"
          disabled={cart.length === 0 || submitting}
          isLoading={submitting}
          onClick={openCheckoutConfirm}
        >
          Complete Sale · {formatCurrency(totals.totalAmount)}
        </Button>
      </div>
    </div>
  );

  return (
    <div className="flex flex-col h-screen bg-background text-foreground overflow-hidden">
      {/* Dedicated Terminal Header */}
      <header className="h-12 bg-surface border-b border-border px-3 sm:px-4 flex items-center justify-between gap-3 shrink-0">
        <div className="flex items-center gap-2.5 min-w-0">
          <Link
            to="/dashboard"
            className="inline-flex items-center gap-1.5 h-8 px-2.5 rounded-[5px] border border-border bg-background hover:bg-surface-hover text-xs font-medium text-foreground shrink-0"
          >
            <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
            <span className="hidden sm:inline">Exit Terminal</span>
          </Link>
          <div className="min-w-0 hidden md:block">
            <p className="text-[13px] font-semibold text-foreground truncate">
              {businessName} <span className="text-muted-foreground font-normal">· POS</span>
            </p>
          </div>
        </div>

        {/* Desktop Search + Barcode */}
        <div className="hidden md:flex items-center gap-2 flex-1 max-w-2xl">
          <SearchInput
            ref={searchInputRef}
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            onClear={() => setSearch('')}
            placeholder="Search products or SKU..."
            shortcutHint="F2"
            ariaLabel="Search POS products"
          />
          <form onSubmit={handleBarcodeSubmit} className="flex items-center gap-1.5 w-64 shrink-0">
            <div className="relative flex-1">
              <Barcode
                className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-muted-foreground"
                aria-hidden="true"
              />
              <input
                ref={barcodeInputRef}
                type="text"
                value={barcodeInput}
                onChange={(e) => setBarcodeInput(e.target.value)}
                placeholder="Scan barcode..."
                aria-label="Scan barcode"
                className="h-9 w-full rounded-[5px] border border-input bg-surface pl-8 pr-8 text-xs font-mono text-foreground placeholder:text-muted-foreground focus-visible:outline-none focus-visible:border-ring"
              />
              <kbd className="pointer-events-none absolute right-2 top-1/2 -translate-y-1/2 text-[10px] font-mono text-muted-foreground bg-muted px-1 rounded-[3px] border border-border">
                F4
              </kbd>
            </div>
            <Button type="submit" size="sm" variant="outline" isLoading={barcodeLoading} className="h-9">
              Add
            </Button>
          </form>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <ThemeSwitcher compact />
          <Link to="/sales">
            <Button type="button" variant="outline" size="sm" className="h-8 text-xs">
              <Receipt className="h-3.5 w-3.5" aria-hidden="true" />
              <span className="hidden sm:inline">Sales History</span>
            </Button>
          </Link>
        </div>
      </header>

      {/* Post-sale Confirmation Banner */}
      {completedSale && (
        <div className="px-4 py-2 bg-[var(--iq-success-bg)] border-b border-[var(--iq-success-border)] flex flex-wrap items-center justify-between gap-2 text-xs shrink-0">
          <div className="flex items-center gap-2 text-[var(--iq-success)] font-medium">
            <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>
              Sale <strong className="font-mono">{completedSale.invoiceNumber}</strong> completed ·{' '}
              {formatCurrency(completedSale.totalAmount)}
            </span>
          </div>
          <div className="flex items-center gap-2">
            <Button
              type="button"
              size="xs"
              variant="outline"
              onClick={() => setReceiptSaleId(completedSale._id)}
            >
              View / Print Receipt
            </Button>
            <button
              type="button"
              onClick={() => setCompletedSale(null)}
              className="text-muted-foreground hover:text-foreground underline cursor-pointer"
            >
              Dismiss
            </button>
          </div>
        </div>
      )}

      {/* Main Split Workspace */}
      <div className="flex-1 grid grid-cols-1 lg:grid-cols-12 min-h-0">
        {/* Left Catalog */}
        <section
          aria-label="POS product catalog"
          className="lg:col-span-7 xl:col-span-8 flex flex-col min-h-0 overflow-hidden"
        >
          {/* Mobile Sticky Search + Barcode */}
          <div className="md:hidden p-3 pb-2 space-y-2 border-b border-border bg-surface shrink-0">
            <SearchInput
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              onClear={() => setSearch('')}
              placeholder="Search products or SKU..."
              ariaLabel="Search POS products"
            />
            <form onSubmit={handleBarcodeSubmit} className="flex items-center gap-2">
              <Input
                value={barcodeInput}
                onChange={(e) => setBarcodeInput(e.target.value)}
                placeholder="Barcode / SKU..."
                aria-label="Scan barcode"
                icon={Barcode}
                className="font-mono text-xs"
              />
              <Button type="submit" size="sm" variant="outline" isLoading={barcodeLoading} className="h-9 shrink-0">
                Add
              </Button>
            </form>
          </div>

          {/* Category + View Mode Bar */}
          <div className="px-3 sm:px-4 py-2.5 border-b border-border bg-surface/60 flex flex-wrap items-center justify-between gap-2 shrink-0">
            <div className="w-full sm:w-56">
              <SearchableSelect
                value={categoryFilter}
                selectedOption={selectedCategoryObj}
                fetchOptions={fetchCategoryOptions}
                allowAll
                allLabel="All Categories"
                placeholder="Filter by category"
                onChange={(val, opt) => {
                  setCategoryFilter(val);
                  setSelectedCategoryObj(opt);
                }}
              />
            </div>

            <SegmentedControl
              size="sm"
              ariaLabel="Catalog layout"
              value={catalogView}
              onChange={setCatalogView}
              options={[
                { value: 'grid', label: 'Grid', icon: LayoutGrid },
                { value: 'list', label: 'List', icon: List },
              ]}
            />
          </div>

          {/* Scrollable Product Selection Area */}
          <div className="flex-1 overflow-y-auto p-3 sm:p-4 pb-24 lg:pb-4">
            {loadingProducts ? (
              <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-2.5">
                {Array.from({ length: 9 }).map((_, idx) => (
                  <div
                    key={idx}
                    className="h-24 rounded-[6px] border border-border bg-surface animate-pulse"
                  />
                ))}
              </div>
            ) : products.length === 0 ? (
              <div className="h-48 flex flex-col items-center justify-center text-center">
                <p className="text-sm font-medium text-foreground">No matching products</p>
                <p className="text-xs text-muted-foreground mt-1">
                  Try another search term or category filter.
                </p>
              </div>
            ) : catalogView === 'grid' ? (
              <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-2.5">
                {products.map((prod) => {
                  const stock = Number(prod.stockQuantity || 0);
                  const inCart = cart.find((c) => c.productId === prod._id);
                  const isLow = stock > 0 && stock <= Number(prod.minimumStock || 5);
                  return (
                    <button
                      key={prod._id}
                      type="button"
                      disabled={stock <= 0}
                      onClick={() => addProductToCart(prod)}
                      aria-label={`Add ${prod.productName} to cart`}
                      className={`text-left rounded-[7px] border p-3 bg-surface transition-colors flex flex-col justify-between gap-2.5 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed hover:border-primary/60 ${
                        inCart ? 'border-primary ring-1 ring-primary' : 'border-border'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <p className="text-[13px] font-semibold text-foreground leading-snug line-clamp-2">
                            {prod.productName}
                          </p>
                          <p className="text-[11px] font-mono text-muted-foreground mt-0.5 truncate">
                            {prod.sku}
                          </p>
                        </div>
                        {inCart && (
                          <span className="shrink-0 px-1.5 py-0.5 rounded-[4px] bg-primary text-primary-foreground text-[11px] font-bold tabular-nums">
                            {inCart.quantity}×
                          </span>
                        )}
                      </div>

                      <div className="flex items-baseline justify-between gap-2 pt-1">
                        <span className="text-sm font-bold text-foreground tabular-nums">
                          {formatCurrency(prod.sellingPrice)}
                        </span>
                        <span
                          className={`text-[11px] tabular-nums font-medium ${
                            stock <= 0
                              ? 'text-destructive'
                              : isLow
                              ? 'text-[var(--iq-warning)]'
                              : 'text-muted-foreground'
                          }`}
                        >
                          {stock <= 0 ? 'Out of stock' : `${stock} ${prod.unit || 'pcs'}`}
                        </span>
                      </div>
                    </button>
                  );
                })}
              </div>
            ) : (
              <div className="rounded-[8px] border border-border bg-surface divide-y divide-border overflow-hidden">
                {products.map((prod) => {
                  const stock = Number(prod.stockQuantity || 0);
                  const inCart = cart.find((c) => c.productId === prod._id);
                  return (
                    <div
                      key={prod._id}
                      className="px-3.5 py-2.5 flex items-center justify-between gap-3 hover:bg-surface-hover"
                    >
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-2">
                          <p className="text-[13px] font-semibold text-foreground truncate">
                            {prod.productName}
                          </p>
                          {inCart && (
                            <span className="px-1.5 py-0.5 rounded-[4px] bg-primary text-primary-foreground text-[10.5px] font-bold tabular-nums">
                              {inCart.quantity}×
                            </span>
                          )}
                        </div>
                        <p className="text-[11px] font-mono text-muted-foreground">
                          {prod.sku} · {stock} {prod.unit || 'pcs'} available
                        </p>
                      </div>
                      <span className="text-[13px] font-bold tabular-nums text-foreground shrink-0">
                        {formatCurrency(prod.sellingPrice)}
                      </span>
                      <Button
                        type="button"
                        size="xs"
                        variant={inCart ? 'primary' : 'outline'}
                        disabled={stock <= 0}
                        aria-label={`Add ${prod.productName} to cart`}
                        onClick={() => addProductToCart(prod)}
                      >
                        <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>Add</span>
                      </Button>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </section>

        {/* Right Desktop Cart & Checkout */}
        <aside
          aria-label="Current sale and checkout"
          className="hidden lg:flex lg:col-span-5 xl:col-span-4 border-l border-border min-h-0 overflow-hidden"
        >
          <div className="w-full h-full">{renderCartAndCheckout()}</div>
        </aside>
      </div>

      {/* Mobile Fixed Bottom Cart Bar (never overlaps last item thanks to pb-24) */}
      <div className="lg:hidden fixed bottom-0 inset-x-0 z-30 bg-surface border-t border-border px-4 py-2.5 flex items-center justify-between gap-3 shadow-[0_-2px_10px_rgba(0,0,0,0.08)]">
        <div className="min-w-0">
          <p className="text-xs text-muted-foreground tabular-nums">
            {cart.length} {pluralize(cart.length, 'item')} ({totalUnits} {pluralize(totalUnits, 'unit')})
          </p>
          <p className="text-base font-bold text-foreground tabular-nums">
            {formatCurrency(totals.totalAmount)}
          </p>
        </div>
        <Button
          type="button"
          variant="primary"
          size="md"
          onClick={() => setMobileCartOpen(true)}
          className="shrink-0"
        >
          <ShoppingCart className="h-4 w-4" aria-hidden="true" />
          <span>View Cart</span>
        </Button>
      </div>

      {/* Mobile Full-Height Cart Drawer */}
      <Drawer
        isOpen={mobileCartOpen}
        onClose={() => setMobileCartOpen(false)}
        title="Current Sale"
        size="md"
        className="p-0"
      >
        <div className="h-full -m-5">{renderCartAndCheckout()}</div>
      </Drawer>

      {/* Clear Cart Confirmation */}
      <ConfirmDialog
        isOpen={confirmClearOpen}
        onClose={() => setConfirmClearOpen(false)}
        onConfirm={resetCart}
        variant="danger"
        title="Clear current sale?"
        message="All items, discounts, and payment inputs in the active cart will be cleared."
        confirmText="Clear Sale"
      />

      {/* Checkout Confirmation Dialog */}
      <Dialog
        isOpen={checkoutConfirmOpen}
        onClose={() => !submitting && setCheckoutConfirmOpen(false)}
        title="Confirm Sale Checkout"
        description="Verify final amounts before committing this transaction."
        size="sm"
        footer={
          <>
            <Button
              type="button"
              variant="outline"
              onClick={() => setCheckoutConfirmOpen(false)}
              disabled={submitting}
            >
              Back
            </Button>
            <Button
              type="button"
              variant="primary"
              isLoading={submitting}
              onClick={handleCompleteSale}
            >
              Confirm & Complete Sale
            </Button>
          </>
        }
      >
        <div className="space-y-3 text-xs">
          <div className="rounded-[6px] border border-border bg-muted/30 p-3 space-y-1.5">
            <div className="flex justify-between">
              <span className="text-muted-foreground">Customer</span>
              <span className="font-medium text-foreground">
                {customerName.trim() || 'Walk-in Customer'}
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-muted-foreground">Items / Units</span>
              <span className="font-medium tabular-nums text-foreground">
                {cart.length} / {totalUnits}
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-muted-foreground">Payment</span>
              <span className="font-medium uppercase text-foreground">
                {paymentMethod.replace('_', ' ')} · {paymentStatus}
              </span>
            </div>
            {paymentMethod !== 'cash' && paymentStatus !== 'pending' && (
              <p className="text-[11px] text-muted-foreground pt-1 border-t border-border">
                Manual payment confirmation (no external payment gateway).
              </p>
            )}
          </div>

          <TransactionSummary
            rows={[
              { label: 'Amount Received', amount: effectivePaidAmount, tone: 'positive' },
              ...(balanceDue > 0
                ? [{ label: 'Outstanding Balance', amount: balanceDue, tone: 'warning' }]
                : []),
              ...(changeDue > 0 ? [{ label: 'Change Due', amount: changeDue }] : []),
            ]}
            totalLabel="Total Payable"
            totalAmount={totals.totalAmount}
          />
        </div>
      </Dialog>

      {/* Receipt Preview */}
      {receiptSaleId && (
        <Suspense fallback={null}>
          <ReceiptModal
            saleId={receiptSaleId}
            isOpen={Boolean(receiptSaleId)}
            onClose={() => {
              setReceiptSaleId(null);
              requestAnimationFrame(() => searchInputRef.current?.focus());
            }}
          />
        </Suspense>
      )}
    </div>
  );
}

export default POSPage;
