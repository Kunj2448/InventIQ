import React from 'react';
import { CreditCard, Eye, Edit3, Trash2, Calendar, User, Package } from 'lucide-react';
import { Badge } from '@/components/ui/Badge';
import { formatCurrency, formatDate } from '@/utils/formatters';

/**
 * SalesTable Component
 * Displays Customer Sales transactions with Indian Rupee (₹) totals, payment methods, and dates.
 */
export function SalesTable({ sales = [], isAdmin = false, onViewDetails, onEdit, onDelete }) {
  if (!sales || sales.length === 0) return null;

  return (
    <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white shadow-xs">
      <table className="w-full text-left border-collapse text-xs text-slate-600">
        <thead>
          <tr className="bg-slate-50 border-b border-slate-200 font-bold text-slate-600 uppercase tracking-wider text-[11px]">
            <th className="py-3 px-4">Sales Invoice #</th>
            <th className="py-3 px-4">Sale Date</th>
            <th className="py-3 px-4">Sold By</th>
            <th className="py-3 px-4 text-center">Items</th>
            <th className="py-3 px-4 text-right">Total Amount (₹)</th>
            <th className="py-3 px-4 text-center">Payment Method</th>
            <th className="py-3 px-4 text-center">Status</th>
            <th className="py-3 px-4 text-right">Actions</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-100 font-medium">
          {sales.map((sale) => {
            const soldByName = sale.soldBy?.fullName || 'Staff Member';
            const itemsCount = sale.items?.length || 0;

            const paymentMethodLabel = {
              cash: 'Cash',
              card: 'Credit/Debit Card',
              upi: 'UPI / PhonePe',
              bank_transfer: 'Bank Transfer',
              other: 'Other',
            }[sale.paymentMethod || 'cash'] || sale.paymentMethod;

            const statusBadgeVariant = {
              paid: 'success',
              pending: 'warning',
              partial: 'primary',
            }[sale.paymentStatus || 'paid'] || 'secondary';

            return (
              <tr key={sale._id} className="hover:bg-slate-50/80 transition-colors group">
                {/* Invoice Number */}
                <td className="py-2.5 px-4">
                  <div className="flex items-center space-x-2.5">
                    <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-emerald-50 text-emerald-600 font-bold border border-emerald-100 shrink-0">
                      <CreditCard className="h-4 w-4" />
                    </div>
                    <div>
                      <div className="font-mono font-bold text-slate-900 text-xs group-hover:text-blue-600 transition-colors">
                        {sale.invoiceNumber}
                      </div>
                    </div>
                  </div>
                </td>

                {/* Sale Date */}
                <td className="py-2.5 px-4 text-slate-600 text-xs">
                  <div className="flex items-center space-x-1">
                    <Calendar className="h-3.5 w-3.5 text-slate-400 shrink-0" />
                    <span>{formatDate(sale.saleDate)}</span>
                  </div>
                </td>

                {/* Sold By */}
                <td className="py-2.5 px-4 text-slate-800 font-bold text-xs">
                  <div className="flex items-center space-x-1">
                    <User className="h-3.5 w-3.5 text-slate-400 shrink-0" />
                    <span>{soldByName}</span>
                  </div>
                </td>

                {/* Items Count */}
                <td className="py-2.5 px-4 text-center">
                  <span className="inline-flex items-center px-2 py-0.5 rounded-md text-xs font-bold bg-slate-100 text-slate-700 border border-slate-200">
                    <Package className="h-3 w-3 text-slate-500 mr-1" />
                    <span>{itemsCount} {itemsCount === 1 ? 'Item' : 'Items'}</span>
                  </span>
                </td>

                {/* Total Amount */}
                <td className="py-2.5 px-4 text-right font-bold text-slate-900 text-xs">
                  {formatCurrency(sale.totalAmount)}
                </td>

                {/* Payment Method */}
                <td className="py-2.5 px-4 text-center font-medium text-slate-700">
                  <span className="px-2 py-0.5 rounded-md text-[10px] bg-slate-100 border border-slate-200 uppercase font-bold tracking-wider">
                    {paymentMethodLabel}
                  </span>
                </td>

                {/* Payment Status */}
                <td className="py-2.5 px-4 text-center">
                  <Badge variant={statusBadgeVariant} className="capitalize">
                    {sale.paymentStatus || 'paid'}
                  </Badge>
                </td>

                {/* Action Buttons */}
                <td className="py-2.5 px-4 text-right">
                  <div className="flex items-center justify-end space-x-1">
                    <button
                      onClick={() => onViewDetails(sale)}
                      className="p-1.5 text-slate-400 hover:text-blue-600 hover:bg-blue-50 rounded-md transition-colors cursor-pointer"
                      title="View Invoice"
                    >
                      <Eye className="h-3.5 w-3.5" />
                    </button>
                    {isAdmin && (
                      <>
                        <button
                          onClick={() => onEdit(sale)}
                          className="p-1.5 text-slate-400 hover:text-emerald-600 hover:bg-emerald-50 rounded-md transition-colors cursor-pointer"
                          title="Edit Sale"
                        >
                          <Edit3 className="h-3.5 w-3.5" />
                        </button>
                        <button
                          onClick={() => onDelete(sale)}
                          className="p-1.5 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-md transition-colors cursor-pointer"
                          title="Delete Sale"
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
