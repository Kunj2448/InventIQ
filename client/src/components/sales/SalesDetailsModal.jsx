import React from 'react';
import { X, CreditCard, Calendar, User } from 'lucide-react';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { formatCurrency, formatDate } from '@/utils/formatters';

/**
 * SalesDetailsModal Component
 * Read-only itemized customer invoice modal for Sales transactions.
 */
export function SalesDetailsModal({ isOpen, onClose, sale, onEdit }) {
  if (!isOpen || !sale) return null;

  const soldByName = sale.soldBy?.fullName || 'Staff Member';
  const soldByEmail = sale.soldBy?.email || '';
  const items = sale.items || [];

  const paymentMethodLabel = {
    cash: 'Cash Payment',
    card: 'Credit / Debit Card',
    upi: 'UPI / QR Scan',
    bank_transfer: 'Bank Transfer',
    other: 'Other Method',
  }[sale.paymentMethod || 'cash'] || sale.paymentMethod;

  const statusBadgeVariant = {
    paid: 'success',
    pending: 'warning',
    partial: 'primary',
  }[sale.paymentStatus || 'paid'] || 'secondary';

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-gray-900/50 backdrop-blur-xs animate-fadeIn">
      <div className="relative w-full max-w-2xl bg-white rounded-[14px] shadow-xl border border-[#E5E7EB] p-[28px] max-h-[90vh] flex flex-col overflow-hidden transition-all duration-180 ease-out">
        {/* Modal Header */}
        <div className="mb-5 pb-5 border-b border-[#E5E7EB] flex items-start justify-between bg-white">
          <div>
            <div className="flex items-center space-x-2">
              <h3 className="text-[24px] font-mono font-bold text-gray-900 leading-tight">{sale.invoiceNumber}</h3>
              <Badge variant={statusBadgeVariant} className="capitalize">
                {sale.paymentStatus || 'paid'}
              </Badge>
            </div>
            <p className="text-sm text-gray-500 mt-1">Customer Point-of-Sale Billing Invoice</p>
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
                <Calendar className="h-3.5 w-3.5" />
                <span>Sale Date</span>
              </div>
              <p className="font-bold text-gray-900 mt-1 text-sm">
                {formatDate(sale.saleDate)}
              </p>
            </div>

            <div className="p-3.5 bg-gray-50 rounded-[10px] border border-gray-200">
              <div className="flex items-center space-x-1.5 text-gray-500 font-medium text-xs">
                <User className="h-3.5 w-3.5" />
                <span>Billed By</span>
              </div>
              <p className="font-bold text-gray-900 mt-1 text-sm">{soldByName}</p>
              <p className="text-xs text-gray-500 mt-0.5">{soldByEmail}</p>
            </div>

            <div className="p-3.5 bg-gray-50 rounded-[10px] border border-gray-200">
              <div className="flex items-center space-x-1.5 text-gray-500 font-medium text-xs">
                <CreditCard className="h-3.5 w-3.5" />
                <span>Payment Method</span>
              </div>
              <p className="font-bold text-gray-900 mt-1 text-sm">{paymentMethodLabel}</p>
            </div>
          </div>

          {/* Itemized Sold Products Table */}
          <div className="space-y-3">
            <h4 className="text-base font-semibold text-gray-900 mb-3">
              Itemized Line Items ({items.length})
            </h4>
            <div className="border border-gray-200 rounded-[10px] overflow-hidden bg-white">
              <table className="w-full text-left border-collapse text-sm">
                <thead>
                  <tr className="bg-gray-50 border-b border-gray-200 font-semibold text-gray-700 text-xs">
                    <th className="py-3 px-4">Product Name</th>
                    <th className="py-3 px-4 text-center">Sold Qty</th>
                    <th className="py-3 px-4 text-right">Unit Price</th>
                    <th className="py-3 px-4 text-right">Subtotal</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100 font-medium text-sm">
                  {items.map((item, idx) => {
                    const prodName = item.product?.productName || 'Unknown Product';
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
                          {formatCurrency(item.sellingPrice)}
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
              <span className="text-xs font-semibold text-gray-500 uppercase tracking-wider block">Total Bill Amount</span>
              <p className="text-xs text-gray-500 mt-0.5">Inventory stock deducted from catalog balance.</p>
            </div>
            <p className="text-[24px] font-bold text-gray-900">{formatCurrency(sale.totalAmount)}</p>
          </div>

          {/* Transaction Notes */}
          {sale.notes && (
            <div className="p-4 bg-gray-50 rounded-[10px] border border-gray-200">
              <span className="text-xs font-semibold text-gray-500 uppercase block mb-1">Transaction Notes</span>
              <p className="text-gray-700 text-sm">{sale.notes}</p>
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
                onEdit(sale);
              }}
            >
              Edit Sale Invoice
            </Button>
          )}
        </div>
      </div>
    </div>
  );
}
