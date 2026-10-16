import React, { useState, useEffect } from 'react';
import { X, AlertCircle } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';

/**
 * ProductFormModal Component
 * Modal form used for both Adding new products and Editing existing products with Indian Rupee (₹) pricing.
 */
export function ProductFormModal({
  isOpen,
  onClose,
  onSubmit,
  initialData = null,
  categories = [],
  suppliers = [],
  isLoading = false,
}) {
  const isEditMode = !!initialData;

  const [formData, setFormData] = useState({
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
    image: '',
    description: '',
    isActive: true,
  });

  const [validationError, setValidationError] = useState(null);

  useEffect(() => {
    if (initialData) {
      setFormData({
        productName: initialData.productName || '',
        sku: initialData.sku || '',
        barcode: initialData.barcode || '',
        category: typeof initialData.category === 'object' ? initialData.category?._id : initialData.category || '',
        supplier: typeof initialData.supplier === 'object' ? initialData.supplier?._id : initialData.supplier || '',
        purchasePrice: initialData.purchasePrice !== undefined ? String(initialData.purchasePrice) : '',
        sellingPrice: initialData.sellingPrice !== undefined ? String(initialData.sellingPrice) : '',
        stockQuantity: initialData.stockQuantity !== undefined ? String(initialData.stockQuantity) : '0',
        minimumStock: initialData.minimumStock !== undefined ? String(initialData.minimumStock) : '5',
        unit: initialData.unit || 'pcs',
        image: initialData.image || '',
        description: initialData.description || '',
        isActive: initialData.isActive !== undefined ? initialData.isActive : true,
      });
    } else {
      setFormData({
        productName: '',
        sku: `SKU-IND-${Math.floor(1000 + Math.random() * 9000)}`,
        barcode: '',
        category: categories.length > 0 ? categories[0]._id : '',
        supplier: suppliers.length > 0 ? suppliers[0]._id : '',
        purchasePrice: '',
        sellingPrice: '',
        stockQuantity: '0',
        minimumStock: '5',
        unit: 'pcs',
        image: '',
        description: '',
        isActive: true,
      });
    }
    setValidationError(null);
  }, [initialData, isOpen, categories, suppliers]);

  if (!isOpen) return null;

  const handleChange = (e) => {
    const { name, value, type, checked } = e.target;
    setFormData((prev) => ({
      ...prev,
      [name]: type === 'checkbox' ? checked : value,
    }));
    setValidationError(null);
  };

  const handleSubmit = (e) => {
    e.preventDefault();

    if (!formData.productName.trim()) {
      setValidationError('Product name is required.');
      return;
    }
    if (!formData.sku.trim()) {
      setValidationError('SKU code is required.');
      return;
    }
    if (!formData.category) {
      setValidationError('Please select a category.');
      return;
    }
    if (!formData.supplier) {
      setValidationError('Please select a supplier.');
      return;
    }

    const pPrice = Number(formData.purchasePrice);
    const sPrice = Number(formData.sellingPrice);

    if (isNaN(pPrice) || pPrice < 0) {
      setValidationError('Cost price must be a valid non-negative number.');
      return;
    }
    if (isNaN(sPrice) || sPrice < 0) {
      setValidationError('Selling price must be a valid non-negative number.');
      return;
    }
    if (sPrice < pPrice) {
      setValidationError('Selling price cannot be lower than cost price.');
      return;
    }

    onSubmit({
      ...formData,
      purchasePrice: pPrice,
      sellingPrice: sPrice,
      stockQuantity: Number(formData.stockQuantity || 0),
      minimumStock: Number(formData.minimumStock || 5),
    });
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-gray-900/50 backdrop-blur-xs animate-fadeIn">
      <div className="relative w-full max-w-2xl bg-white rounded-[14px] shadow-xl border border-[#E5E7EB] p-[28px] max-h-[90vh] flex flex-col overflow-hidden transition-all duration-180 ease-out">
        {/* Header */}
        <div className="mb-5 pb-5 border-b border-[#E5E7EB] flex items-start justify-between bg-white">
          <div>
            <h3 className="text-[24px] font-bold text-gray-900 leading-tight">
              {isEditMode ? 'Edit Product' : 'Add New Product'}
            </h3>
            <p className="text-sm text-gray-500 mt-1">
              {isEditMode ? 'Update product details and stock thresholds.' : 'Create a new stock item in your inventory catalog.'}
            </p>
          </div>
          <button
            onClick={onClose}
            className="p-2 text-gray-400 hover:text-gray-600 hover:bg-gray-100 rounded-full transition-colors cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Validation Alert Banner */}
        {validationError && (
          <div className="mb-4 p-3 bg-red-50 border border-red-200 rounded-[10px] flex items-center space-x-2 text-red-700 text-xs font-medium">
            <AlertCircle className="h-4 w-4 shrink-0 text-red-600" />
            <span>⚠️ {validationError}</span>
          </div>
        )}

        {/* Form Body */}
        <form onSubmit={handleSubmit} className="overflow-y-auto space-y-6 text-sm pr-1">
          {/* Section: Basic Information */}
          <div className="space-y-4">
            <h4 className="text-base font-semibold text-gray-900 mb-3">Basic Information</h4>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <Input
                label="Product Name *"
                name="productName"
                placeholder="Enter product name"
                value={formData.productName}
                onChange={handleChange}
                required
              />

              <Input
                label="SKU Code *"
                name="sku"
                placeholder="Enter SKU code"
                value={formData.sku}
                onChange={handleChange}
                required
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <Input
                label="Barcode / EAN"
                name="barcode"
                placeholder="Enter barcode"
                value={formData.barcode}
                onChange={handleChange}
              />

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">
                  Category <span className="text-red-500 font-medium ml-1">*</span>
                </label>
                <select
                  name="category"
                  value={formData.category}
                  onChange={handleChange}
                  required
                  className="w-full h-[44px] px-[12px] text-sm bg-white border border-gray-300 rounded-[10px] text-gray-900 focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20 focus:outline-none transition-colors duration-150 cursor-pointer"
                >
                  <option value="" disabled>Select category</option>
                  {categories.map((cat) => (
                    <option key={cat._id} value={cat._id}>
                      {cat.categoryName}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">
                  Supplier <span className="text-red-500 font-medium ml-1">*</span>
                </label>
                <select
                  name="supplier"
                  value={formData.supplier}
                  onChange={handleChange}
                  required
                  className="w-full h-[44px] px-[12px] text-sm bg-white border border-gray-300 rounded-[10px] text-gray-900 focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20 focus:outline-none transition-colors duration-150 cursor-pointer"
                >
                  <option value="" disabled>Select supplier</option>
                  {suppliers.map((sup) => (
                    <option key={sup._id} value={sup._id}>
                      {sup.supplierName}
                    </option>
                  ))}
                </select>
              </div>
            </div>
          </div>

          {/* Section: Pricing & Inventory */}
          <div className="space-y-4">
            <h4 className="text-base font-semibold text-gray-900 mb-3">Pricing & Inventory Details</h4>
            <div className="grid grid-cols-1 sm:grid-cols-4 gap-4">
              <Input
                label="Cost Price (₹) *"
                name="purchasePrice"
                type="number"
                step="0.01"
                min="0"
                placeholder="Enter cost price"
                value={formData.purchasePrice}
                onChange={handleChange}
                required
              />

              <Input
                label="Selling Price (₹) *"
                name="sellingPrice"
                type="number"
                step="0.01"
                min="0"
                placeholder="Enter selling price"
                value={formData.sellingPrice}
                onChange={handleChange}
                required
              />

              <Input
                label="Initial Stock *"
                name="stockQuantity"
                type="number"
                min="0"
                placeholder="Enter initial quantity"
                value={formData.stockQuantity}
                onChange={handleChange}
                required
              />

              <Input
                label="Min Alert Level"
                name="minimumStock"
                type="number"
                min="0"
                placeholder="Enter min stock"
                value={formData.minimumStock}
                onChange={handleChange}
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">Unit Metric</label>
                <select
                  name="unit"
                  value={formData.unit}
                  onChange={handleChange}
                  className="w-full h-[44px] px-[12px] text-sm bg-white border border-gray-300 rounded-[10px] text-gray-900 focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20 focus:outline-none transition-colors duration-150 cursor-pointer"
                >
                  <option value="pcs">Pieces (pcs)</option>
                  <option value="kg">Kilograms (kg)</option>
                  <option value="g">Grams (g)</option>
                  <option value="ltr">Liters (ltr)</option>
                  <option value="box">Box (box)</option>
                  <option value="pack">Pack (pack)</option>
                  <option value="unit">Unit (unit)</option>
                  <option value="meter">Meter (m)</option>
                </select>
              </div>

              <Input
                label="Product Image URL"
                name="image"
                placeholder="Enter image URL"
                value={formData.image}
                onChange={handleChange}
              />
            </div>
          </div>

          {/* Section: Additional Information */}
          <div className="space-y-4">
            <h4 className="text-base font-semibold text-gray-900 mb-3">Additional Information</h4>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">Description</label>
              <textarea
                name="description"
                rows="3"
                placeholder="Enter description..."
                value={formData.description}
                onChange={handleChange}
                className="w-full h-[110px] p-[12px] text-sm bg-white border border-gray-300 rounded-[10px] text-gray-900 placeholder:text-gray-400 focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20 focus:outline-none transition-colors duration-150 resize-none"
              />
            </div>

            <div className="flex items-center space-x-2.5 pt-1">
              <input
                type="checkbox"
                id="isActive"
                name="isActive"
                checked={formData.isActive}
                onChange={handleChange}
                className="h-4 w-4 rounded border-gray-300 text-blue-600 focus:ring-blue-500/20 cursor-pointer"
              />
              <label htmlFor="isActive" className="text-sm font-medium text-gray-700 cursor-pointer select-none">
                Product Active (Available for Point-of-Sale billing)
              </label>
            </div>
          </div>

          {/* Modal Footer */}
          <div className="mt-6 pt-6 border-t border-[#E5E7EB] flex items-center justify-end space-x-3">
            <Button type="button" variant="secondary" onClick={onClose} disabled={isLoading}>
              Cancel
            </Button>
            <Button type="submit" variant="primary" isLoading={isLoading}>
              {isEditMode ? 'Update Product' : 'Create Product'}
            </Button>
          </div>
        </form>
      </div>
    </div>
  );
}
