import React, { useState, useEffect } from 'react';
import { X, Plus, Trash2, AlertCircle } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { formatCurrency } from '@/utils/formatters';

/**
 * SalesFormModal Component
 * Point-of-sale customer billing form with live stock availability verification and automatic subtotals calculation.
 */
export function SalesFormModal({
  isOpen,
  onClose,
  onSubmit,
  initialData = null,
  products = [],
  isLoading = false,
}) {
  const isEditMode = !!initialData;

  const [formData, setFormData] = useState({
    invoiceNumber: '',
    saleDate: new Date().toISOString().split('T')[0],
    paymentMethod: 'cash',
    paymentStatus: 'paid',
    notes: '',
  });

  // Dynamic Array of Sold Item Rows
  const [items, setItems] = useState([
    { product: '', quantity: 1, sellingPrice: 0, subtotal: 0, availableStock: 0 },
  ]);

  const [validationError, setValidationError] = useState(null);

  useEffect(() => {
    if (initialData) {
      setFormData({
        invoiceNumber: initialData.invoiceNumber || '',
        saleDate: initialData.saleDate ? new Date(initialData.saleDate).toISOString().split('T')[0] : new Date().toISOString().split('T')[0],
        paymentMethod: initialData.paymentMethod || 'cash',
        paymentStatus: initialData.paymentStatus || 'paid',
        notes: initialData.notes || '',
      });

      if (initialData.items && Array.isArray(initialData.items) && initialData.items.length > 0) {
        setItems(
          initialData.items.map((item) => {
            const prodId = typeof item.product === 'object' ? item.product?._id : item.product;
            const matchedProd = products.find((p) => p._id === prodId);
            return {
              product: prodId,
              quantity: item.quantity || 1,
              sellingPrice: item.sellingPrice || 0,
              subtotal: item.subtotal || (item.quantity * item.sellingPrice) || 0,
              availableStock: matchedProd ? matchedProd.stockQuantity : 999,
            };
          })
        );
      }
    } else {
      const defaultProd = products.length > 0 ? products[0] : null;
      const stableKey =
        typeof crypto !== 'undefined' && crypto.randomUUID
          ? crypto.randomUUID()
          : `sale-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
      setFormData({
        invoiceNumber: `INV-${new Date().getFullYear()}-${Math.floor(100000 + Math.random() * 900000)}`,
        saleDate: new Date().toISOString().split('T')[0],
        paymentMethod: 'cash',
        paymentStatus: 'paid',
        notes: '',
        idempotencyKey: stableKey,
      });
      setItems([
        {
          product: defaultProd ? defaultProd._id : '',
          quantity: 1,
          sellingPrice: defaultProd ? defaultProd.sellingPrice || 0 : 0,
          subtotal: defaultProd ? defaultProd.sellingPrice || 0 : 0,
          availableStock: defaultProd ? defaultProd.stockQuantity : 0,
        },
      ]);
    }
    setValidationError(null);
  }, [initialData, isOpen, products]);

  if (!isOpen) return null;

  const handleHeaderChange = (e) => {
    const { name, value } = e.target;
    setFormData((prev) => ({ ...prev, [name]: value }));
    setValidationError(null);
  };

  const handleItemChange = (index, field, value) => {
    setItems((prevItems) => {
      const updated = [...prevItems];
      const targetItem = { ...updated[index], [field]: value };

      if (field === 'product') {
        const selectedProd = products.find((p) => p._id === value);
        if (selectedProd) {
          targetItem.sellingPrice = selectedProd.sellingPrice || 0;
          targetItem.availableStock = selectedProd.stockQuantity || 0;
        }
      }

      const qty = Number(targetItem.quantity) || 0;
      const price = Number(targetItem.sellingPrice) || 0;
      targetItem.subtotal = qty * price;

      updated[index] = targetItem;
      return updated;
    });
    setValidationError(null);
  };

  const handleAddItemRow = () => {
    const defaultProd = products.length > 0 ? products[0] : null;
    setItems((prev) => [
      ...prev,
      {
        product: defaultProd ? defaultProd._id : '',
        quantity: 1,
        sellingPrice: defaultProd ? defaultProd.sellingPrice || 0 : 0,
        subtotal: defaultProd ? defaultProd.sellingPrice || 0 : 0,
        availableStock: defaultProd ? defaultProd.stockQuantity : 0,
      },
    ]);
  };

  const handleRemoveItemRow = (index) => {
    if (items.length <= 1) {
      setValidationError('Sale transaction must contain at least one item.');
      return;
    }
    setItems((prev) => prev.filter((_, i) => i !== index));
  };

  const grandTotal = items.reduce((sum, item) => sum + (Number(item.subtotal) || 0), 0);

  const handleSubmit = (e) => {
    e.preventDefault();

    if (items.length === 0) {
      setValidationError('Please add at least one product item to the sale.');
      return;
    }

    const requestedByProduct = {};
    for (let i = 0; i < items.length; i++) {
      const item = items[i];
      if (!item.product) {
        setValidationError(`Row ${i + 1}: Please select a product.`);
        return;
      }
      if (Number(item.quantity) <= 0) {
        setValidationError(`Row ${i + 1}: Quantity must be greater than 0.`);
        return;
      }

      const selectedProd = products.find((p) => p._id === item.product);
      if (selectedProd && (selectedProd.status === 'archived' || !selectedProd.isActive) && !isEditMode) {
        setValidationError(`Row ${i + 1}: '${selectedProd.productName}' is archived and cannot be sold.`);
        return;
      }

      requestedByProduct[item.product] = (requestedByProduct[item.product] || 0) + Number(item.quantity);
      if (selectedProd && requestedByProduct[item.product] > selectedProd.stockQuantity && !isEditMode) {
        setValidationError(
          `Row ${i + 1}: Insufficient stock for '${selectedProd.productName}'. Available: ${selectedProd.stockQuantity}, Requested total: ${requestedByProduct[item.product]}.`
        );
        return;
      }
    }

    onSubmit({
      ...formData,
      items: items.map((item) => ({
        product: item.product,
        quantity: Number(item.quantity),
        sellingPrice: Number(item.sellingPrice),
        subtotal: Number(item.subtotal),
      })),
      totalAmount: grandTotal,
    });
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-gray-900/50 backdrop-blur-xs animate-fadeIn">
      <div className="relative w-full max-w-3xl bg-white rounded-[14px] shadow-xl border border-[#E5E7EB] p-[28px] max-h-[90vh] flex flex-col overflow-hidden transition-all duration-180 ease-out">
        {/* Header */}
        <div className="mb-5 pb-5 border-b border-[#E5E7EB] flex items-start justify-between bg-white">
          <div>
            <h3 className="text-[24px] font-bold text-gray-900 leading-tight">
              {isEditMode ? 'Edit Sales Invoice' : 'New Customer Sale (POS)'}
            </h3>
            <p className="text-sm text-gray-500 mt-1">
              Record point-of-sale customer billing. Saving will automatically reduce inventory stock.
            </p>
          </div>
          <button
            onClick={onClose}
            className="p-2 text-gray-400 hover:text-gray-600 hover:bg-gray-100 rounded-full transition-colors cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Validation Alert */}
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
                label="Sales Invoice # *"
                name="invoiceNumber"
                placeholder="Enter invoice number"
                value={formData.invoiceNumber}
                onChange={handleHeaderChange}
                required
              />

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">Sale Date</label>
                <input
                  type="date"
                  name="saleDate"
                  value={formData.saleDate}
                  onChange={handleHeaderChange}
                  className="w-full h-[44px] px-[12px] text-sm bg-white border border-gray-300 rounded-[10px] text-gray-900 focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20 focus:outline-none transition-colors duration-150"
                />
              </div>
            </div>
          </div>

          {/* Section: Product Line Items */}
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <h4 className="text-base font-semibold text-gray-900">
                Products Sold ({items.length})
              </h4>
              <Button type="button" variant="secondary" size="sm" onClick={handleAddItemRow} className="text-xs h-8">
                <Plus className="h-3.5 w-3.5" />
                <span>Add Product Line</span>
              </Button>
            </div>

            <div className="space-y-3 max-h-60 overflow-y-auto pr-1">
              {items.map((item, index) => {
                const selectedProd = products.find((p) => p._id === item.product);
                const isOutOfStock = selectedProd && Number(item.quantity) > selectedProd.stockQuantity;

                return (
                  <div key={index} className={`p-4 border rounded-[10px] grid grid-cols-12 gap-3 items-start transition-colors ${isOutOfStock ? 'bg-red-50 border-red-200' : 'bg-gray-50 border-gray-200'}`}>
                    {/* Product: col-span-4 */}
                    <div className="col-span-4">
                      <div className="flex items-center justify-between mb-1.5 h-4">
                        <label className="block text-xs font-medium text-gray-600 truncate">Product</label>
                        {selectedProd && (
                          <span className={`text-[11px] font-semibold truncate ${selectedProd.stockQuantity <= 3 ? 'text-amber-600' : 'text-gray-500'}`}>
                            Stock: {selectedProd.stockQuantity} {selectedProd.unit || 'pcs'}
                          </span>
                        )}
                      </div>
                      <select
                        value={item.product}
                        onChange={(e) => handleItemChange(index, 'product', e.target.value)}
                        required
                        className="w-full h-[44px] px-3 text-sm bg-white border border-gray-300 rounded-[10px] text-gray-900 focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20 focus:outline-none cursor-pointer truncate"
                      >
                        <option value="" disabled>Select product</option>
                        {products.map((prod) => (
                          <option key={prod._id} value={prod._id} disabled={!prod.isActive}>
                            {prod.productName} ({prod.sku})
                          </option>
                        ))}
                      </select>
                    </div>

                    {/* Quantity: col-span-3 */}
                    <div className="col-span-3">
                      <div className="flex items-center mb-1.5 h-4">
                        <label className="block text-xs font-medium text-gray-600 truncate">Quantity</label>
                      </div>
                      <div className="flex items-center justify-between w-full h-[44px] px-1 bg-white border border-gray-300 rounded-[10px]">
                        <button
                          type="button"
                          onClick={() => handleItemChange(index, 'quantity', Math.max(1, Number(item.quantity) - 1))}
                          disabled={Number(item.quantity) <= 1}
                          className="w-8 h-8 rounded-md bg-gray-100 hover:bg-gray-200 text-gray-700 font-bold flex items-center justify-center transition-colors cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed text-sm shrink-0"
                        >
                          -
                        </button>
                        <input
                          type="number"
                          min="1"
                          value={item.quantity}
                          onChange={(e) => handleItemChange(index, 'quantity', Math.max(1, parseInt(e.target.value) || 1))}
                          className="w-full h-8 text-center text-sm font-semibold text-gray-900 border-none focus:outline-none bg-transparent"
                        />
                        <button
                          type="button"
                          onClick={() => handleItemChange(index, 'quantity', Number(item.quantity) + 1)}
                          className="w-8 h-8 rounded-md bg-gray-100 hover:bg-gray-200 text-gray-700 font-bold flex items-center justify-center transition-colors cursor-pointer text-sm shrink-0"
                        >
                          +
                        </button>
                      </div>
                    </div>

                    {/* Selling Price: col-span-2 */}
                    <div className="col-span-2">
                      <div className="flex items-center justify-end mb-1.5 h-4">
                        <label className="block text-xs font-medium text-gray-600 truncate">Selling Price (₹)</label>
                      </div>
                      <input
                        type="number"
                        step="0.01"
                        min="0"
                        value={item.sellingPrice}
                        onChange={(e) => handleItemChange(index, 'sellingPrice', e.target.value)}
                        required
                        className="w-full h-[44px] px-3 text-sm bg-white border border-gray-300 rounded-[10px] text-gray-900 focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20 focus:outline-none text-right font-medium"
                      />
                    </div>

                    {/* Subtotal: col-span-2 */}
                    <div className="col-span-2 text-right">
                      <div className="flex items-center justify-end mb-1.5 h-4">
                        <label className="block text-xs font-medium text-gray-600 truncate">Subtotal</label>
                      </div>
                      <div className="h-[44px] flex items-center justify-end font-semibold text-gray-900 text-sm sm:text-base">
                        {formatCurrency(item.subtotal)}
                      </div>
                    </div>

                    {/* Delete Action: col-span-1 */}
                    <div className="col-span-1 flex flex-col items-center">
                      <div className="flex items-center justify-center mb-1.5 h-4">
                        <span className="block text-xs text-transparent select-none">Action</span>
                      </div>
                      <div className="h-[44px] flex items-center justify-center">
                        <button
                          type="button"
                          onClick={() => handleRemoveItemRow(index)}
                          className="text-gray-400 hover:text-red-600 p-2 rounded-lg hover:bg-red-50 transition-colors cursor-pointer"
                          title="Remove Row"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Section: Summary Card */}
          <div className="p-5 bg-gray-50 rounded-[12px] border border-gray-200 space-y-2">
            <div className="flex items-center justify-between text-sm text-gray-600">
              <span>Subtotal ({items.length} line items)</span>
              <span className="font-semibold text-gray-900">{formatCurrency(grandTotal)}</span>
            </div>
            <div className="pt-3 border-t border-gray-200 flex items-center justify-between">
              <div>
                <span className="text-xs font-semibold text-gray-500 uppercase tracking-wider block">Grand Total</span>
                <span className="text-xs text-gray-500">Calculated bill amount</span>
              </div>
              <p className="text-[24px] font-bold text-gray-900 text-right">{formatCurrency(grandTotal)}</p>
            </div>
          </div>

          {/* Section: Payment */}
          <div className="p-5 bg-gray-50/80 border border-gray-200 rounded-[12px] space-y-4">
            <h4 className="text-base font-semibold text-gray-900">Payment & Notes</h4>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">
                  Payment Method <span className="text-red-500 font-medium ml-1">*</span>
                </label>
                <select
                  name="paymentMethod"
                  value={formData.paymentMethod}
                  onChange={handleHeaderChange}
                  required
                  className="w-full h-[44px] px-[12px] text-sm bg-white border border-gray-300 rounded-[10px] text-gray-900 focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20 focus:outline-none transition-colors duration-150 cursor-pointer"
                >
                  <option value="cash">Cash</option>
                  <option value="card">Credit / Debit Card</option>
                  <option value="upi">UPI / PhonePe</option>
                  <option value="bank_transfer">Bank Transfer</option>
                  <option value="other">Other Method</option>
                </select>
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">Payment Status</label>
                <select
                  name="paymentStatus"
                  value={formData.paymentStatus}
                  onChange={handleHeaderChange}
                  className="w-full h-[44px] px-[12px] text-sm bg-white border border-gray-300 rounded-[10px] text-gray-900 focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20 focus:outline-none transition-colors duration-150 cursor-pointer"
                >
                  <option value="paid">Paid (Fully Settled)</option>
                  <option value="pending">Pending Payment</option>
                  <option value="partial">Partial Payment</option>
                </select>
              </div>

              <Input
                label="Transaction Notes"
                name="notes"
                placeholder="Enter notes..."
                value={formData.notes}
                onChange={handleHeaderChange}
              />
            </div>
          </div>

          {/* Modal Footer */}
          <div className="mt-6 pt-6 border-t border-[#E5E7EB] flex items-center justify-end space-x-3">
            <Button type="button" variant="secondary" onClick={onClose} disabled={isLoading}>
              Cancel
            </Button>
            <Button type="submit" variant="primary" isLoading={isLoading}>
              {isEditMode ? 'Update Sales Invoice' : 'Complete Customer Sale'}
            </Button>
          </div>
        </form>
      </div>
    </div>
  );
}
