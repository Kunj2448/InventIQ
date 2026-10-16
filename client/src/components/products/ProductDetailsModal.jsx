import React from 'react';
import { X, Package, Tag, AlertTriangle, Layers, Building2 } from 'lucide-react';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { formatCurrency } from '@/utils/formatters';

/**
 * ProductDetailsModal Component
 * Read-only modal displaying detailed product metadata, stock health status, and vendor information.
 */
export function ProductDetailsModal({ isOpen, onClose, product, onEdit }) {
  if (!isOpen || !product) return null;

  const isLowStock = product.stockQuantity <= product.minimumStock;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-gray-900/50 backdrop-blur-xs animate-fadeIn">
      <div className="relative w-full max-w-xl bg-white rounded-[14px] shadow-xl border border-[#E5E7EB] p-[28px] max-h-[90vh] flex flex-col overflow-hidden transition-all duration-180 ease-out">
        {/* Modal Header */}
        <div className="mb-5 pb-5 border-b border-[#E5E7EB] flex items-start justify-between bg-white">
          <div>
            <div className="flex items-center space-x-2">
              <h3 className="text-[24px] font-bold text-gray-900 leading-tight">{product.productName}</h3>
              <Badge variant={product.isActive ? 'success' : 'secondary'}>
                {product.isActive ? 'Active' : 'Inactive'}
              </Badge>
            </div>
            <p className="text-sm text-gray-500 mt-1 font-mono">
              SKU: {product.sku} {product.barcode ? `• Barcode: ${product.barcode}` : ''}
            </p>
          </div>
          <button
            onClick={onClose}
            className="p-2 text-gray-400 hover:text-gray-600 hover:bg-gray-100 rounded-full transition-colors cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Modal Body */}
        <div className="overflow-y-auto space-y-6 text-sm text-gray-600 pr-1">
          {/* Low Stock Alert Banner */}
          {isLowStock && (
            <div className="p-3 bg-amber-50 border border-amber-200 rounded-[10px] flex items-center space-x-2 text-amber-800 text-xs font-semibold">
              <AlertTriangle className="h-4 w-4 shrink-0 text-amber-600" />
              <span>Low Stock Warning: Current balance ({product.stockQuantity}) is at or below alert threshold ({product.minimumStock}).</span>
            </div>
          )}

          {/* Metric Cards */}
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-4">
            <div className="p-3.5 bg-gray-50 rounded-[10px] border border-gray-200">
              <span className="text-xs text-gray-500 block font-medium">Cost Price</span>
              <span className="text-base font-bold text-gray-900 mt-1 block">
                {formatCurrency(product.purchasePrice)}
              </span>
            </div>

            <div className="p-3.5 bg-gray-50 rounded-[10px] border border-gray-200">
              <span className="text-xs text-gray-500 block font-medium">Selling Price</span>
              <span className="text-base font-bold text-emerald-600 mt-1 block">
                {formatCurrency(product.sellingPrice)}
              </span>
            </div>

            <div className="p-3.5 bg-gray-50 rounded-[10px] border border-gray-200 col-span-2 sm:col-span-1">
              <span className="text-xs text-gray-500 block font-medium">Stock Balance</span>
              <span className={`text-base font-bold mt-1 block ${isLowStock ? 'text-amber-600' : 'text-gray-900'}`}>
                {product.stockQuantity} {product.unit || 'pcs'}
              </span>
            </div>
          </div>

          {/* Metadata Specs */}
          <div className="space-y-4">
            <h4 className="text-base font-semibold text-gray-900 mb-3">Product Specification</h4>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="flex items-center space-x-3 p-3 bg-gray-50 rounded-[10px] border border-gray-200">
                <Layers className="h-4 w-4 text-gray-400 shrink-0" />
                <div>
                  <span className="text-xs text-gray-500 block">Category</span>
                  <span className="font-semibold text-gray-900 text-sm">
                    {product.category?.categoryName || 'Uncategorized'}
                  </span>
                </div>
              </div>

              <div className="flex items-center space-x-3 p-3 bg-gray-50 rounded-[10px] border border-gray-200">
                <Building2 className="h-4 w-4 text-gray-400 shrink-0" />
                <div>
                  <span className="text-xs text-gray-500 block">Supplier Vendor</span>
                  <span className="font-semibold text-gray-900 text-sm">
                    {product.supplier?.supplierName || 'Unknown Vendor'}
                  </span>
                </div>
              </div>
            </div>
          </div>

          {/* Description */}
          {product.description && (
            <div className="space-y-2">
              <h4 className="text-base font-semibold text-gray-900 mb-2">Description</h4>
              <p className="text-gray-700 bg-gray-50 p-3.5 rounded-[10px] border border-gray-200 leading-relaxed text-sm">
                {product.description}
              </p>
            </div>
          )}
        </div>

        {/* Footer Actions */}
        <div className="mt-6 pt-6 border-t border-[#E5E7EB] flex items-center justify-end space-x-3">
          <Button variant="secondary" onClick={onClose}>
            Close
          </Button>
          {onEdit && (
            <Button
              variant="primary"
              onClick={() => {
                onClose();
                onEdit(product);
              }}
            >
              Edit Product
            </Button>
          )}
        </div>
      </div>
    </div>
  );
}
