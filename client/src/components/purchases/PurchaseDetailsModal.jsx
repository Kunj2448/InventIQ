import React from 'react';
import { X, ShoppingCart, Truck, Calendar, User } from 'lucide-react';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { formatCurrency, formatDate } from '@/utils/formatters';

/**
 * PurchaseDetailsModal Component
 * Itemized invoice preview modal for Purchase Orders.
 */
export function PurchaseDetailsModal({ isOpen, onClose, purchase, onEdit }) {
  if (!isOpen || !purchase) return null;

  const supplierName = purchase.supplier?.supplierName || 'Unknown Vendor';
  const supplierPhone = purchase.supplier?.phone || '';
  const createdByName = purchase.purchasedBy?.fullName || 'System User';
  const items = purchase.items || [];

  const statusBadgeVariant = {
    paid: 'success',
    pending: 'warning',
    partial: 'primary',
  }[purchase.paymentStatus || 'paid'] || 'secondary';

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-gray-900/50 backdrop-blur-xs animate-fadeIn">
      <div className="relative w-full max-w-2xl bg-white rounded-[14px] shadow-xl border border-[#E5E7EB] p-[28px] max-h-[90vh] flex flex-col overflow-hidden transition-all duration-180 ease-out">
        {/* Modal Header */}
        <div className="mb-5 pb-5 border-b border-[#E5E7EB] flex items-start justify-between bg-white">
          <div>
            <div className="flex items-center space-x-2">
              <h3 className="text-[24px] font-mono font-bold text-gray-900 leading-tight">{purchase.invoiceNumber}</h3>
              <Badge variant={statusBadgeVariant} className="capitalize">
                {purchase.paymentStatus || 'paid'}
              </Badge>
            </div>
            <p className="text-sm text-gray-500 mt-1">Purchase Order Invoice Preview</p>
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
          {/* Top Info Cards */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="p-3.5 bg-gray-50 rounded-[10px] border border-gray-200">
              <div className="flex items-center space-x-1.5 text-gray-500 font-medium text-xs">
                <Truck className="h-3.5 w-3.5" />
                <span>Supplier</span>
              </div>
              <p className="font-bold text-gray-900 mt-1 text-sm">{supplierName}</p>
              {supplierPhone && <p className="text-xs text-gray-500 mt-0.5">{supplierPhone}</p>}
            </div>

            <div className="p-3.5 bg-gray-50 rounded-[10px] border border-gray-200">
              <div className="flex items-center space-x-1.5 text-gray-500 font-medium text-xs">
                <Calendar className="h-3.5 w-3.5" />
                <span>Purchase Date</span>
              </div>
              <p className="font-bold text-gray-900 mt-1 text-sm">
                {formatDate(purchase.purchaseDate)}
              </p>
            </div>

            <div className="p-3.5 bg-gray-50 rounded-[10px] border border-gray-200">
              <div className="flex items-center space-x-1.5 text-gray-500 font-medium text-xs">
                <User className="h-3.5 w-3.5" />
                <span>Created By</span>
              </div>
              <p className="font-bold text-gray-900 mt-1 text-sm">{createdByName}</p>
              <p className="text-xs text-gray-500 mt-0.5">{purchase.purchasedBy?.email || ''}</p>
            </div>
          </div>

          {/* Itemized Purchased Products Table */}
          <div className="space-y-3">
            <h4 className="text-base font-semibold text-gray-900 mb-3">
              Purchased Items Breakdown ({items.length})
            </h4>
            <div className="border border-gray-200 rounded-[10px] overflow-hidden bg-white">
              <table className="w-full text-left border-collapse text-sm">
                <thead>
                  <tr className="bg-gray-50 border-b border-gray-200 font-semibold text-gray-700 text-xs">
                    <th className="py-3 px-4">Product Name</th>
                    <th className="py-3 px-4 text-center">Purchased Qty</th>
                    <th className="py-3 px-4 text-right">Unit Cost</th>
                    <th className="py-3 px-4 text-right">Subtotal</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100 font-medium text-sm">
                  {items.map((item, idx) => {
                    const prodName = item.product?.productName || 'Unknown Item';
                    const sku = item.product?.sku || 'N/A';
                    const unit = item.product?.unit || 'pcs';

                    return (
                      <tr key={idx} className="hover:bg-gray-50/50">
                        <td className="py-3 px-4">
                          <div className="font-semibold text-gray-900">{prodName}</div>
                          <div className="text-xs text-gray-400 font-mono">SKU: {sku}</div>
                        </td>
                        <td className="py-3 px-4 text-center font-bold text-gray-800">
                          {item.quantity} {unit}
                        </td>
                        <td className="py-3 px-4 text-right text-gray-600">
                          {formatCurrency(item.purchasePrice)}
                        </td>
                        <td className="py-3 px-4 text-right font-bold text-gray-900">
                          {formatCurrency(item.subtotal)}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>

          {/* Grand Total Summary Card */}
          <div className="p-5 bg-gray-50 rounded-[12px] border border-gray-200 flex items-center justify-between">
            <div>
              <span className="text-xs font-semibold text-gray-500 uppercase tracking-wider block">Total Invoice Amount</span>
              <p className="text-xs text-gray-500 mt-0.5">Stock has been added to inventory balance.</p>
            </div>
            <p className="text-[24px] font-bold text-gray-900">{formatCurrency(purchase.totalAmount)}</p>
          </div>

          {/* Order Notes */}
          {purchase.notes && (
            <div className="p-4 bg-gray-50 rounded-[10px] border border-gray-200">
              <span className="text-xs font-semibold text-gray-500 uppercase block mb-1">Order Notes</span>
              <p className="text-gray-700 text-sm">{purchase.notes}</p>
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
                onEdit(purchase);
              }}
            >
              Edit Purchase Order
            </Button>
          )}
        </div>
      </div>
    </div>
  );
}
