import React from 'react';
import { ShoppingCart, Eye, Edit3, Trash2, Calendar, User, Package } from 'lucide-react';
import { Badge } from '@/components/ui/Badge';
import { formatCurrency, formatDate } from '@/utils/formatters';

/**
 * PurchaseTable Component
 * Displays Purchase Orders with Indian Rupee (₹) grand totals, payment status, and dates.
 */
export function PurchaseTable({ purchases = [], onViewDetails, onEdit, onDelete }) {
  if (!purchases || purchases.length === 0) return null;

  return (
    <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white shadow-xs">
      <table className="w-full text-left border-collapse text-xs text-slate-600">
        <thead>
          <tr className="bg-slate-50 border-b border-slate-200 font-bold text-slate-600 uppercase tracking-wider text-[11px]">
            <th className="py-3 px-4">Purchase Invoice #</th>
            <th className="py-3 px-4">Supplier</th>
            <th className="py-3 px-4">Purchase Date</th>
            <th className="py-3 px-4 text-center">Items</th>
            <th className="py-3 px-4 text-right">Grand Total (₹)</th>
            <th className="py-3 px-4">Created By</th>
            <th className="py-3 px-4 text-center">Payment Status</th>
            <th className="py-3 px-4 text-right">Actions</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-100 font-medium">
          {purchases.map((purchase) => {
            const supplierName = purchase.supplier?.supplierName || 'Unknown Vendor';
            const createdByName = purchase.purchasedBy?.fullName || 'System User';
            const itemsCount = purchase.items?.length || 0;

            const statusBadgeVariant = {
              paid: 'success',
              pending: 'warning',
              partial: 'primary',
            }[purchase.paymentStatus || 'paid'] || 'secondary';

            return (
              <tr key={purchase._id} className="hover:bg-slate-50/80 transition-colors group">
                {/* Invoice Number */}
                <td className="py-2.5 px-4">
                  <div className="flex items-center space-x-2.5">
                    <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-amber-50 text-amber-600 font-bold border border-amber-100 shrink-0">
                      <ShoppingCart className="h-4 w-4" />
                    </div>
                    <div>
                      <div className="font-mono font-bold text-slate-900 text-xs group-hover:text-blue-600 transition-colors">
                        {purchase.invoiceNumber}
                      </div>
                    </div>
                  </div>
                </td>

                {/* Supplier */}
                <td className="py-2.5 px-4 font-bold text-slate-800 text-xs">
                  {supplierName}
                </td>

                {/* Purchase Date */}
                <td className="py-2.5 px-4 text-slate-600 text-xs">
                  <div className="flex items-center space-x-1">
                    <Calendar className="h-3.5 w-3.5 text-slate-400 shrink-0" />
                    <span>{formatDate(purchase.purchaseDate)}</span>
                  </div>
                </td>

                {/* Items Purchased Count */}
                <td className="py-2.5 px-4 text-center">
                  <span className="inline-flex items-center px-2 py-0.5 rounded-md text-xs font-bold bg-slate-100 text-slate-700 border border-slate-200">
                    <Package className="h-3 w-3 text-slate-500 mr-1" />
                    <span>{itemsCount} {itemsCount === 1 ? 'Item' : 'Items'}</span>
                  </span>
                </td>

                {/* Grand Total */}
                <td className="py-2.5 px-4 text-right font-bold text-slate-900 text-xs">
                  {formatCurrency(purchase.totalAmount)}
                </td>

                {/* Created By */}
                <td className="py-2.5 px-4 text-slate-600 text-xs">
                  <div className="flex items-center space-x-1">
                    <User className="h-3.5 w-3.5 text-slate-400 shrink-0" />
                    <span>{createdByName}</span>
                  </div>
                </td>

                {/* Payment Status */}
                <td className="py-2.5 px-4 text-center">
                  <Badge variant={statusBadgeVariant} className="capitalize">
                    {purchase.paymentStatus || 'paid'}
                  </Badge>
                </td>

                {/* Action Buttons */}
                <td className="py-2.5 px-4 text-right">
                  <div className="flex items-center justify-end space-x-1">
                    <button
                      onClick={() => onViewDetails(purchase)}
                      className="p-1.5 text-slate-400 hover:text-blue-600 hover:bg-blue-50 rounded-md transition-colors cursor-pointer"
                      title="View Invoice"
                    >
                      <Eye className="h-3.5 w-3.5" />
                    </button>
                    <button
                      onClick={() => onEdit(purchase)}
                      className="p-1.5 text-slate-400 hover:text-emerald-600 hover:bg-emerald-50 rounded-md transition-colors cursor-pointer"
                      title="Edit Purchase"
                    >
                      <Edit3 className="h-3.5 w-3.5" />
                    </button>
                    <button
                      onClick={() => onDelete(purchase)}
                      className="p-1.5 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-md transition-colors cursor-pointer"
                      title="Delete Order"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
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
