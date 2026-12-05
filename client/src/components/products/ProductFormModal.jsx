import React, { useState, useEffect, useCallback } from 'react';
import { Dialog } from '@/components/ui/Dialog';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { Select, Textarea } from '@/components/ui/FormControls';
import { InlineAlert } from '@/components/ui/InlineAlert';
import { SearchableSelect } from '@/components/common/SearchableSelect';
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

export function ProductFormModal({
  isOpen,
  onClose,
  onSubmit,
  initialData = null,
  loading = false,
  serverError = '',
}) {
  const isEdit = Boolean(initialData?._id);
  const [form, setForm] = useState(INITIAL_FORM);
  const [selectedCategoryObj, setSelectedCategoryObj] = useState(null);
  const [selectedSupplierObj, setSelectedSupplierObj] = useState(null);
  const [errors, setErrors] = useState({});

  useEffect(() => {
    if (!isOpen) return;
    if (initialData) {
      const catId = initialData.category?._id || initialData.category || '';
      const supId = initialData.supplier?._id || initialData.supplier || '';
      setForm({
        productName: initialData.productName || '',
        sku: initialData.sku || '',
        barcode: initialData.barcode || '',
        category: catId,
        supplier: supId,
        purchasePrice: initialData.purchasePrice !== undefined ? String(initialData.purchasePrice) : '',
        sellingPrice: initialData.sellingPrice !== undefined ? String(initialData.sellingPrice) : '',
        stockQuantity: initialData.stockQuantity !== undefined ? String(initialData.stockQuantity) : '0',
        minimumStock: initialData.minimumStock !== undefined ? String(initialData.minimumStock) : '5',
        unit: initialData.unit || 'pcs',
        description: initialData.description || '',
        status: initialData.status || (initialData.isActive === false ? 'archived' : 'active'),
      });
      setSelectedCategoryObj(
        catId && initialData.category?.categoryName
          ? { _id: catId, label: initialData.category.categoryName }
          : null
      );
      setSelectedSupplierObj(
        supId && initialData.supplier?.supplierName
          ? { _id: supId, label: initialData.supplier.supplierName }
          : null
      );
    } else {
      setForm(INITIAL_FORM);
      setSelectedCategoryObj(null);
      setSelectedSupplierObj(null);
    }
    setErrors({});
  }, [isOpen, initialData]);

  const fetchCategories = useCallback(async (search, signal) => {
    const res = await categoryService.getCategoryOptions({ search, limit: 25 }, signal);
    return (res?.data?.categories || []).map((c) => ({ _id: c._id, label: c.categoryName }));
  }, []);

  const fetchSuppliers = useCallback(async (search, signal) => {
    const res = await supplierService.getSupplierOptions({ search, limit: 25 }, signal);
    return (res?.data?.suppliers || []).map((s) => ({ _id: s._id, label: s.supplierName }));
  }, []);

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
    if (form.minimumStock === '' || !Number.isFinite(minStock) || minStock < 0) {
      nextErrors.minimumStock = 'Enter a valid non-negative minimum stock.';
    }
    if (!isEdit) {
      const openStock = Number(form.stockQuantity);
      if (form.stockQuantity === '' || !Number.isFinite(openStock) || openStock < 0) {
        nextErrors.stockQuantity = 'Opening stock must be 0 or greater.';
      }
    }
    setErrors(nextErrors);
    return Object.keys(nextErrors).length === 0;
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!validate() || loading) return;

    const payload = {
      productName: form.productName.trim(),
      sku: form.sku.trim().toUpperCase(),
      barcode: form.barcode.trim(),
      category: form.category,
      supplier: form.supplier,
      purchasePrice: Number(form.purchasePrice),
      sellingPrice: Number(form.sellingPrice),
      minimumStock: Number(form.minimumStock),
      unit: form.unit,
      description: form.description.trim(),
      status: form.status,
      isActive: form.status === 'active',
    };

    if (!isEdit) {
      payload.stockQuantity = Number(form.stockQuantity || 0);
    }

    await onSubmit(payload);
  };

  const pNum = Number(form.purchasePrice);
  const sNum = Number(form.sellingPrice);
  const estMargin =
    Number.isFinite(pNum) && Number.isFinite(sNum) && form.purchasePrice !== '' && form.sellingPrice !== ''
      ? sNum - pNum
      : null;

  return (
    <Dialog
      isOpen={isOpen}
      onClose={onClose}
      size="lg"
      title={isEdit ? 'Edit Product' : 'Add New Product'}
      description={
        isEdit
          ? 'Update product catalog metadata, pricing, and minimum thresholds.'
          : 'Create a new inventory item with transactional opening stock.'
      }
      footer={
        <>
          <Button type="button" variant="secondary" onClick={onClose} disabled={loading}>
            Cancel
          </Button>
          <Button type="submit" form="product-form" isLoading={loading} disabled={loading}>
            {isEdit ? 'Save Changes' : 'Create Product'}
          </Button>
        </>
      }
    >
      <form id="product-form" onSubmit={handleSubmit} className="space-y-6">
        {serverError && (
          <InlineAlert variant="error" title="Could not save product">
            {serverError}
          </InlineAlert>
        )}

        {/* Section 1: Basic Information */}
        <div className="space-y-3.5">
          <h3 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground border-b border-border pb-1.5">
            Basic Information
          </h3>

          <Input
            label="Product Name"
            required
            placeholder="e.g., Samsung 25W USB-C Fast Charger"
            value={form.productName}
            onChange={(e) => setForm((f) => ({ ...f, productName: e.target.value }))}
            error={errors.productName}
          />

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <Input
              label="SKU"
              required
              placeholder="e.g., SAM-CHG-25W"
              value={form.sku}
              onChange={(e) => setForm((f) => ({ ...f, sku: e.target.value.toUpperCase() }))}
              error={errors.sku}
              hint="Automatically normalized to uppercase"
            />
            <Input
              label="Barcode (Optional)"
              placeholder="Scan or enter barcode"
              value={form.barcode}
              onKeyDown={(e) => {
                // Support USB barcode scanners that send Enter after scanning
                if (e.key === 'Enter') e.preventDefault();
              }}
              onChange={(e) => setForm((f) => ({ ...f, barcode: e.target.value }))}
              error={errors.barcode}
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <SearchableSelect
              label="Category"
              required
              value={form.category}
              selectedOption={selectedCategoryObj}
              onChange={(val, opt) => {
                setForm((f) => ({ ...f, category: val }));
                setSelectedCategoryObj(opt);
              }}
              fetchOptions={fetchCategories}
              placeholder="Select category..."
              searchPlaceholder="Search categories..."
              error={errors.category}
            />
            <SearchableSelect
              label="Supplier"
              required
              value={form.supplier}
              selectedOption={selectedSupplierObj}
              onChange={(val, opt) => {
                setForm((f) => ({ ...f, supplier: val }));
                setSelectedSupplierObj(opt);
              }}
              fetchOptions={fetchSuppliers}
              placeholder="Select supplier..."
              searchPlaceholder="Search suppliers..."
              error={errors.supplier}
            />
          </div>

          <Select
            label="Unit of Measurement"
            options={UNIT_OPTIONS}
            value={form.unit}
            onChange={(e) => setForm((f) => ({ ...f, unit: e.target.value }))}
          />
        </div>

        {/* Section 2: Pricing */}
        <div className="space-y-3.5">
          <h3 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground border-b border-border pb-1.5">
            Pricing (INR)
          </h3>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <Input
              label="Purchase Price (₹)"
              type="number"
              step="0.01"
              min="0"
              required
              value={form.purchasePrice}
              onChange={(e) => setForm((f) => ({ ...f, purchasePrice: e.target.value }))}
              error={errors.purchasePrice}
            />
            <Input
              label="Selling Price (₹)"
              type="number"
              step="0.01"
              min="0"
              required
              value={form.sellingPrice}
              onChange={(e) => setForm((f) => ({ ...f, sellingPrice: e.target.value }))}
              error={errors.sellingPrice}
            />
          </div>

          {estMargin !== null && (
            <p className="text-xs text-muted-foreground tabular-nums">
              Estimated current unit margin:{' '}
              <span
                className={`font-semibold ${
                  estMargin >= 0 ? 'text-[var(--iq-success)]' : 'text-destructive'
                }`}
              >
                {formatCurrency(estMargin, true)}
              </span>
            </p>
          )}
        </div>

        {/* Section 3: Inventory */}
        <div className="space-y-3.5">
          <h3 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground border-b border-border pb-1.5">
            Inventory
          </h3>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <Input
              label={isEdit ? 'Current Stock (Read-Only)' : 'Opening Stock Quantity'}
              type="number"
              step="any"
              min="0"
              disabled={isEdit}
              value={form.stockQuantity}
              onChange={(e) => setForm((f) => ({ ...f, stockQuantity: e.target.value }))}
              error={errors.stockQuantity}
              hint={
                isEdit
                  ? 'Stock changes must go through Purchases, Sales, or Stock Adjustments.'
                  : 'Recorded as opening_stock in the immutable inventory ledger.'
              }
            />
            <Input
              label="Minimum Stock Threshold"
              type="number"
              step="any"
              min="0"
              required
              value={form.minimumStock}
              onChange={(e) => setForm((f) => ({ ...f, minimumStock: e.target.value }))}
              error={errors.minimumStock}
              hint="Low-stock alerts trigger at or below this quantity."
            />
          </div>
        </div>

        {/* Section 4: Additional Information */}
        <div className="space-y-3.5">
          <h3 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground border-b border-border pb-1.5">
            Additional Information
          </h3>

          <Textarea
            label="Description (Optional)"
            placeholder="Specifications, compatibility notes, or warranty terms..."
            maxLength={500}
            value={form.description}
            onChange={(e) => setForm((f) => ({ ...f, description: e.target.value }))}
          />
        </div>
      </form>
    </Dialog>
  );
}
