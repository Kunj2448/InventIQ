import React from 'react';
import { Eye, Edit3, Trash2, Package, AlertCircle } from 'lucide-react';
import { Badge } from '@/components/ui/Badge';
import { formatCurrency } from '@/utils/formatters';

/**
 * ProductTable Component
 * Responsive tabular layout displaying products with INR currency and stock indicators.
 */
export function ProductTable({ products = [], isAdmin = false, onViewDetails, onEdit, onDelete }) {
  if (!products || products.length === 0) return null;

  return (
    <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white shadow-xs">
      <table className="w-full text-left border-collapse text-xs text-slate-600">
        <thead>
          <tr className="bg-slate-50 border-b border-slate-200 font-bold text-slate-600 uppercase tracking-wider text-[11px]">
            <th className="py-3 px-4">Product Details</th>
            <th className="py-3 px-4">SKU / Barcode</th>
            <th className="py-3 px-4">Category</th>
            <th className="py-3 px-4">Supplier</th>
            <th className="py-3 px-4 text-right">Cost Price (₹)</th>
            <th className="py-3 px-4 text-right">Sale Price (₹)</th>
            <th className="py-3 px-4 text-center">Stock</th>
            <th className="py-3 px-4 text-center">Status</th>
            <th className="py-3 px-4 text-right">Actions</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-100 font-medium">
          {products.map((product) => {
            const isLowStock = product.stockQuantity <= product.minimumStock;
            const categoryName = product.category?.categoryName || 'Uncategorized';
            const supplierName = product.supplier?.supplierName || 'N/A';

            return (
              <tr key={product._id} className="hover:bg-slate-50/80 transition-colors group">
                {/* Image & Product Name */}
                <td className="py-2.5 px-4">
                  <div className="flex items-center space-x-3">
                    {product.image ? (
                      <img
                        src={product.image}
                        alt={product.productName}
                        className="h-9 w-9 rounded-lg object-cover border border-slate-200 shrink-0"
                      />
                    ) : (
                      <div className="h-9 w-9 rounded-lg bg-blue-50 text-blue-600 flex items-center justify-center font-bold text-xs shrink-0 border border-blue-100">
                        <Package className="h-4 w-4" />
                      </div>
                    )}
                    <div>
                      <div className="font-bold text-slate-900 text-xs group-hover:text-blue-600 transition-colors">
                        {product.productName}
                      </div>
                      <div className="text-[10px] text-slate-400 font-normal line-clamp-1">
                        {product.unit ? `${product.unit.toUpperCase()} unit` : 'pcs'}
                      </div>
                    </div>
                  </div>
                </td>

                {/* SKU & Barcode */}
                <td className="py-2.5 px-4 font-mono text-slate-700">
                  <div className="font-bold text-slate-900 text-xs">{product.sku}</div>
                  {product.barcode && (
                    <div className="text-[10px] text-slate-400">BC: {product.barcode}</div>
                  )}
                </td>

                {/* Category */}
                <td className="py-2.5 px-4 text-slate-700 font-medium text-xs">{categoryName}</td>

                {/* Supplier */}
                <td className="py-2.5 px-4 text-slate-600 truncate max-w-[140px] text-xs">{supplierName}</td>

                {/* Purchase Price */}
                <td className="py-2.5 px-4 text-right text-slate-600 font-medium text-xs">
                  {formatCurrency(product.purchasePrice)}
                </td>

                {/* Selling Price */}
                <td className="py-2.5 px-4 text-right font-bold text-slate-900 text-xs">
                  {formatCurrency(product.sellingPrice)}
                </td>

                {/* Stock Quantity */}
                <td className="py-2.5 px-4 text-center">
                  <div className="inline-flex flex-col items-center">
                    <span
                      className={`font-bold text-xs px-2 py-0.5 rounded-md ${
                        product.stockQuantity === 0
                          ? 'bg-rose-100 text-rose-800'
                          : isLowStock
                          ? 'bg-amber-100 text-amber-800'
                          : 'bg-emerald-100 text-emerald-800'
                      }`}
                    >
                      {product.stockQuantity} {product.unit || 'pcs'}
                    </span>
                    {isLowStock && (
                      <span className="text-[10px] text-amber-600 font-semibold mt-0.5 flex items-center">
                        <AlertCircle className="h-3 w-3 mr-0.5 inline" /> Low Stock
                      </span>
                    )}
                  </div>
                </td>

                {/* Status */}
                <td className="py-2.5 px-4 text-center">
                  <Badge variant={product.isActive ? 'success' : 'secondary'}>
                    {product.isActive ? 'Active' : 'Inactive'}
                  </Badge>
                </td>

                {/* Action Buttons */}
                <td className="py-2.5 px-4 text-right">
                  <div className="flex items-center justify-end space-x-1">
                    <button
                      onClick={() => onViewDetails(product)}
                      className="p-1.5 text-slate-400 hover:text-blue-600 hover:bg-blue-50 rounded-md transition-colors cursor-pointer"
                      title="View Details"
                    >
                      <Eye className="h-3.5 w-3.5" />
                    </button>
                    {isAdmin && (
                      <>
                        <button
                          onClick={() => onEdit(product)}
                          className="p-1.5 text-slate-400 hover:text-emerald-600 hover:bg-emerald-50 rounded-md transition-colors cursor-pointer"
                          title="Edit Product"
                        >
                          <Edit3 className="h-3.5 w-3.5" />
                        </button>
                        <button
                          onClick={() => onDelete(product)}
                          className="p-1.5 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-md transition-colors cursor-pointer"
                          title="Delete Product"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </>
                    )}
                  </div>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
