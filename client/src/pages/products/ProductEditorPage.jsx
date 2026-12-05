import React, { useState, useEffect, useCallback, useMemo } from 'react';
import { useParams, useNavigate, Link } from 'react-router-dom';
import { ArrowLeft, Info } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { CurrencyInput, NumberInput } from '@/components/ui/NumberInput';
import { Select, Textarea } from '@/components/ui/FormControls';
import { FormSection } from '@/components/ui/FormSection';
import { StickyActionBar } from '@/components/ui/StickyActionBar';
import { InlineAlert } from '@/components/ui/InlineAlert';
import { Skeleton } from '@/components/ui/Skeleton';
import { ConfirmDialog } from '@/components/common/ConfirmDialog';
import { SearchableSelect } from '@/components/common/SearchableSelect';
import { ErrorCard } from '@/components/common/ErrorCard';
import { useToast } from '@/context/ToastContext';
import productService from '@/services/productService';
import categoryService from '@/services/categoryService';
import supplierService from '@/services/supplierService';
import { formatCurrency } from '@/utils/formatters';

const UNIT_OPTIONS = [
  { value: 'pcs', label: 'Pieces (pcs)' },
  { value: 'unit', label: 'Unit (unit)' },
  { value: 'box', label: 'Box (box)' },
  { value: 'pack', label: 'Pack (pack)' },
  { value: 'kg', label: 'Kilograms (kg)' },
  { value: 'g', label: 'Grams (g)' },
  { value: 'ltr', label: 'Liters (ltr)' },
  { value: 'ml', label: 'Milliliters (ml)' },
  { value: 'meter', label: 'Meters (meter)' },
  { value: 'other', label: 'Other' },
];

const INITIAL_FORM = {
  productName: '',
  sku: '',
  barcode: '',
  category: '',
  supplier: '',
  purchasePrice: '',
  sellingPrice: '',
  stockQuantity: '0',
  minimumStock: '5',
  unit: 'pcs',
  description: '',
  status: 'active',
};

export function ProductEditorPage() {
  const { id } = useParams();
  const isEdit = Boolean(id);
  const navigate = useNavigate();
  const { showToast } = useToast();

  const [form, setForm] = useState(INITIAL_FORM);
  const [initialSnapshot, setInitialSnapshot] = useState(JSON.stringify(INITIAL_FORM));
  const [selectedCategoryObj, setSelectedCategoryObj] = useState(null);
  const [selectedSupplierObj, setSelectedSupplierObj] = useState(null);
  const [loadingInitial, setLoadingInitial] = useState(isEdit);
  const [loadError, setLoadError] = useState(null);
  const [saving, setSaving] = useState(false);
  const [saveState, setSaveState] = useState('idle'); // 'idle' | 'saved' | 'error'
  const [serverError, setServerError] = useState('');
  const [errors, setErrors] = useState({});
  const [discardDialogOpen, setDiscardDialogOpen] = useState(false);

  const loadProduct = useCallback(async () => {
    if (!id) return;
    setLoadingInitial(true);
    setLoadError(null);
    try {
      const res = await productService.getProductById(id);
      const prod = res?.data?.product || res?.data;
      if (!res?.success || !prod) {
        throw new Error(res?.message || 'Product not found');
      }
      const catId = prod.category?._id || prod.category || '';
      const supId = prod.supplier?._id || prod.supplier || '';
      const populated = {
        productName: prod.productName || '',
        sku: prod.sku || '',
        barcode: prod.barcode || '',
        category: catId,
        supplier: supId,
        purchasePrice: prod.purchasePrice !== undefined ? String(prod.purchasePrice) : '',
        sellingPrice: prod.sellingPrice !== undefined ? String(prod.sellingPrice) : '',
        stockQuantity: prod.stockQuantity !== undefined ? String(prod.stockQuantity) : '0',
        minimumStock: prod.minimumStock !== undefined ? String(prod.minimumStock) : '5',
        unit: prod.unit || 'pcs',
        description: prod.description || '',
        status: prod.status || (prod.isActive === false ? 'archived' : 'active'),
      };
      setForm(populated);
      setInitialSnapshot(JSON.stringify(populated));
      setSelectedCategoryObj(
        catId && prod.category?.categoryName ? { _id: catId, label: prod.category.categoryName } : null
      );
      setSelectedSupplierObj(
        supId && prod.supplier?.supplierName ? { _id: supId, label: prod.supplier.supplierName } : null
      );
    } catch (err) {
      setLoadError(err?.response?.data?.message || err?.message || 'Failed to load product');
    } finally {
      setLoadingInitial(false);
    }
  }, [id]);

  useEffect(() => {
    if (isEdit) {
      loadProduct();
    }
  }, [isEdit, loadProduct]);

  const isDirty = useMemo(() => JSON.stringify(form) !== initialSnapshot, [form, initialSnapshot]);

  useEffect(() => {
    if (!isDirty) return undefined;
    const handleBeforeUnload = (e) => {
      e.preventDefault();
      e.returnValue = '';
    };
    window.addEventListener('beforeunload', handleBeforeUnload);
    return () => window.removeEventListener('beforeunload', handleBeforeUnload);
  }, [isDirty]);

  const fetchCategories = useCallback(async (search, signal) => {
    const res = await categoryService.getCategoryOptions({ search, limit: 25 }, signal);
    return (res?.data?.categories || []).map((c) => ({ _id: c._id, label: c.categoryName }));
  }, []);

  const fetchSuppliers = useCallback(async (search, signal) => {
    const res = await supplierService.getSupplierOptions({ search, limit: 25 }, signal);
    return (res?.data?.suppliers || []).map((s) => ({ _id: s._id, label: s.supplierName }));
  }, []);

  const updateField = (key, value) => {
    setForm((prev) => ({ ...prev, [key]: value }));
    if (saveState !== 'idle') setSaveState('idle');
    if (errors[key]) {
      setErrors((prev) => {
        const next = { ...prev };
        delete next[key];
        return next;
      });
    }
  };

  const validate = () => {
    const nextErrors = {};
    if (!form.productName.trim() || form.productName.trim().length < 2) {
      nextErrors.productName = 'Product name must be at least 2 characters.';
    }
    if (!form.sku.trim()) {
      nextErrors.sku = 'SKU is required.';
    }
    if (!form.category) {
      nextErrors.category = 'Category is required.';
    }
    if (!form.supplier) {
      nextErrors.supplier = 'Supplier is required.';
    }
    const pPrice = Number(form.purchasePrice);
    if (form.purchasePrice === '' || !Number.isFinite(pPrice) || pPrice < 0) {
      nextErrors.purchasePrice = 'Enter a valid non-negative purchase price.';
    }
    const sPrice = Number(form.sellingPrice);
    if (form.sellingPrice === '' || !Number.isFinite(sPrice) || sPrice < 0) {
      nextErrors.sellingPrice = 'Enter a valid non-negative selling price.';
    }
    const minStock = Number(form.minimumStock);
    if (form.minimumStock === '' || !Number.isInteger(minStock) || minStock < 0) {
      nextErrors.minimumStock = 'Low-stock threshold must be a non-negative integer.';
    }
    if (!isEdit) {
      const qty = Number(form.stockQuantity);
      if (form.stockQuantity === '' || !Number.isInteger(qty) || qty < 0) {
        nextErrors.stockQuantity = 'Opening stock must be a non-negative integer.';
      }
    }
    setErrors(nextErrors);
    return Object.keys(nextErrors).length === 0;
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!validate()) return;

    setSaving(true);
    setSaveState('idle');
    setServerError('');
    try {
      const payload = {
        productName: form.productName.trim(),
        sku: form.sku.trim().toUpperCase(),
        barcode: form.barcode.trim() || null,
        category: form.category,
        supplier: form.supplier,
        purchasePrice: Number(form.purchasePrice),
        sellingPrice: Number(form.sellingPrice),
        minimumStock: Number(form.minimumStock),
        unit: form.unit,
        description: form.description.trim(),
        status: form.status,
      };
      if (!isEdit) {
        payload.stockQuantity = Number(form.stockQuantity);
      }

      if (isEdit) {
        await productService.updateProduct(id, payload);
        setInitialSnapshot(JSON.stringify(form));
        setSaveState('saved');
        showToast({ title: 'Product updated', message: `${payload.productName} saved.`, variant: 'success' });
      } else {
        await productService.createProduct(payload);
        setSaveState('saved');
        showToast({ title: 'Product created', message: `${payload.productName} added to catalog.`, variant: 'success' });
      }
      navigate('/products');
    } catch (err) {
      setSaveState('error');
      setServerError(err?.response?.data?.message || err?.message || 'Unable to save product.');
    } finally {
      setSaving(false);
    }
  };

  const handleCancelClick = () => {
    if (isDirty) {
      setDiscardDialogOpen(true);
    } else {
      navigate('/products');
    }
  };

  const purchaseVal = Number(form.purchasePrice);
  const sellingVal = Number(form.sellingPrice);
  const marginRs =
    Number.isFinite(purchaseVal) && Number.isFinite(sellingVal) && form.purchasePrice !== '' && form.sellingPrice !== ''
      ? sellingVal - purchaseVal
      : null;
  const marginPct = marginRs !== null && sellingVal > 0 ? (marginRs / sellingVal) * 100 : null;

  if (loadingInitial) {
    return (
      <div className="max-w-5xl mx-auto space-y-5">
        <Skeleton className="h-8 w-64" />
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          <Skeleton className="lg:col-span-8 h-96" />
          <Skeleton className="lg:col-span-4 h-64" />
        </div>
      </div>
    );
  }

  if (loadError) {
    return (
      <div className="max-w-4xl mx-auto space-y-4">
        <Link to="/products" className="inline-flex items-center gap-1.5 text-xs font-medium text-muted-foreground hover:text-foreground">
          <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
          <span>Back to Products</span>
        </Link>
        <ErrorCard title="Unable to load product" message={loadError} onRetry={loadProduct} />
      </div>
    );
  }

  const barStatus = saving
    ? 'saving'
    : saveState === 'error'
    ? 'error'
    : saveState === 'saved'
    ? 'saved'
    : isDirty
    ? 'dirty'
    : isEdit
    ? 'clean'
    : 'ready';

  return (
    <form onSubmit={handleSubmit} noValidate className="max-w-5xl mx-auto pb-20">
      {/* Header */}
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
        <div className="space-y-1">
          <Link
            to="/products"
            className="inline-flex items-center gap-1.5 text-xs font-medium text-muted-foreground hover:text-foreground"
          >
            <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Products</span>
          </Link>
          <h1 className="text-xl font-semibold tracking-tight text-foreground">
            {isEdit ? form.productName || 'Edit Product' : 'New Product'}
          </h1>
          <p className="text-xs text-muted-foreground">
            {isEdit
              ? 'Update catalog identification, pricing, and low-stock thresholds.'
              : 'Add a new SKU to your inventory catalog.'}
          </p>
        </div>
      </div>

      {serverError && (
        <InlineAlert variant="error" title="Could not save product" className="mb-5">
          <p>{serverError}</p>
        </InlineAlert>
      )}

      {/* Two-Column Structured Editor */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        <div className="lg:col-span-8 space-y-5">
          <FormSection
            title="Basic Information"
            description="Customer-facing product title and optional catalog description."
          >
            <Input
              label="Product Name"
              required
              value={form.productName}
              onChange={(e) => updateField('productName', e.target.value)}
              placeholder="e.g. Ambrane 10000mAh Slim Power Bank"
              error={errors.productName}
            />
            <Textarea
              label="Description"
              rows={3}
              value={form.description}
              onChange={(e) => updateField('description', e.target.value)}
              placeholder="Model details, compatibility, or shelf notes..."
            />
          </FormSection>

          <FormSection
            title="Product Identification"
            description="Unique SKU, barcode for POS scanning, and selling unit."
          >
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <Input
                label="SKU"
                required
                value={form.sku}
                onChange={(e) => updateField('sku', e.target.value.toUpperCase())}
                placeholder="PWR-AMB-10K"
                className="font-mono uppercase"
                error={errors.sku}
              />
              <Input
                label="Barcode (EAN / UPC)"
                value={form.barcode}
                onChange={(e) => updateField('barcode', e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') e.preventDefault();
                }}
                placeholder="Scan or enter barcode"
                className="font-mono"
                helperText="Enter key will not submit form"
              />
              <Select
                label="Unit"
                value={form.unit}
                onChange={(e) => updateField('unit', e.target.value)}
                options={UNIT_OPTIONS}
              />
            </div>
          </FormSection>

          <FormSection
            title="Pricing & Margin"
            description="Unit cost and retail selling price."
          >
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <CurrencyInput
                label="Purchase Cost"
                required
                value={form.purchasePrice}
                onChange={(e) => updateField('purchasePrice', e.target.value)}
                placeholder="0.00"
                error={errors.purchasePrice}
              />
              <CurrencyInput
                label="Selling Price"
                required
                value={form.sellingPrice}
                onChange={(e) => updateField('sellingPrice', e.target.value)}
                placeholder="0.00"
                error={errors.sellingPrice}
              />
            </div>

            {marginRs !== null && (
              <div className="flex items-center justify-between px-3 py-2 rounded-[5px] bg-muted/50 border border-border text-xs tabular-nums">
                <span className="text-muted-foreground">Estimated Unit Margin</span>
                <span className={marginRs >= 0 ? 'font-semibold text-[var(--iq-success)]' : 'font-semibold text-destructive'}>
                  {formatCurrency(marginRs)} {marginPct !== null ? `(${marginPct.toFixed(1)}%)` : ''}
                </span>
              </div>
            )}
          </FormSection>

          <FormSection
            title="Inventory Configuration"
            description="Stock level and low-stock alert threshold."
          >
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              {!isEdit ? (
                <NumberInput
                  label="Opening Stock"
                  required
                  min="0"
                  step="1"
                  value={form.stockQuantity}
                  onChange={(e) => updateField('stockQuantity', e.target.value)}
                  suffix={form.unit}
                  error={errors.stockQuantity}
                />
              ) : (
                <div>
                  <label className="block text-[13px] font-medium text-foreground mb-1.5">
                    Current Stock
                  </label>
                  <div className="h-9 px-3 rounded-[5px] border border-border bg-muted/60 flex items-center justify-between text-[13px] tabular-nums">
                    <span className="font-semibold text-foreground">{form.stockQuantity}</span>
                    <span className="text-xs text-muted-foreground">{form.unit}</span>
                  </div>
                  <p className="mt-1.5 text-xs text-muted-foreground flex items-center gap-1">
                    <Info className="h-3 w-3 shrink-0" aria-hidden="true" />
                    <span>Managed via Purchases & Sales ledger</span>
                  </p>
                </div>
              )}

              <NumberInput
                label="Low Stock Threshold"
                required
                min="0"
                step="1"
                value={form.minimumStock}
                onChange={(e) => updateField('minimumStock', e.target.value)}
                suffix={form.unit}
                helperText="Triggers low-stock alerts at or below this count"
                error={errors.minimumStock}
              />
            </div>
          </FormSection>
        </div>

        <div className="lg:col-span-4 space-y-5">
          <FormSection title="Classification" description="Assign category and primary supplier.">
            <SearchableSelect
              label="Category"
              required
              value={form.category}
              selectedOption={selectedCategoryObj}
              fetchOptions={fetchCategories}
              onChange={(val, opt) => {
                updateField('category', val);
                setSelectedCategoryObj(opt);
              }}
              placeholder="Select category..."
              error={errors.category}
            />
            <SearchableSelect
              label="Supplier"
              required
              value={form.supplier}
              selectedOption={selectedSupplierObj}
              fetchOptions={fetchSuppliers}
              onChange={(val, opt) => {
                updateField('supplier', val);
                setSelectedSupplierObj(opt);
              }}
              placeholder="Select supplier..."
              error={errors.supplier}
            />
          </FormSection>

          <FormSection title="Catalog Status" description="Control availability in POS and Purchases.">
            <Select
              label="Status"
              value={form.status}
              onChange={(e) => updateField('status', e.target.value)}
              options={[
                { value: 'active', label: 'Active (Available for Sale)' },
                { value: 'archived', label: 'Archived (Hidden from POS)' },
              ]}
            />
          </FormSection>
        </div>
      </div>

      <StickyActionBar
        status={barStatus}
        isDirty={isDirty}
        onCancel={handleCancelClick}
        cancelLabel="Discard"
        saveLabel={isEdit ? 'Save Product' : 'Create Product'}
        isSaving={saving}
      />

      <ConfirmDialog
        isOpen={discardDialogOpen}
        onClose={() => setDiscardDialogOpen(false)}
        onConfirm={() => {
          setDiscardDialogOpen(false);
          navigate('/products');
        }}
        variant="warning"
        title="Discard unsaved changes?"
        message="You have unsaved product changes. Leaving this page will discard them."
        confirmText="Discard Changes"
      />
    </form>
  );
}

export default ProductEditorPage;
