import React from 'react';
import { formatCurrency, formatDate } from '@/utils/formatters';

export function RecentTransactionsCard({ title, items = [], type = 'sale', currency = 'INR', timeZone = 'Asia/Kolkata' }) {
  return (
    <div className="bg-white p-5 rounded-[12px] border border-[#E5E7EB] shadow-xs space-y-3">
      <div className="border-b border-gray-100 pb-2.5">
        <h4 className="text-xs font-bold text-[#111827] uppercase tracking-wider">{title}</h4>
      </div>

      <div className="divide-y divide-gray-100 text-xs">
        {items.length === 0 ? (
          <div className="p-4 text-center text-[#6B7280]">
            {type === 'sale' ? 'No recent sales recorded.' : 'No recent purchases recorded.'}
          </div>
        ) : (
          items.map((tx) => (
            <div key={tx._id} className="py-2.5 flex items-center justify-between">
              <div className="min-w-0 pr-2">
                <p className="font-semibold text-[#111827] truncate">{tx.invoiceNumber}</p>
                <p className="text-[10px] text-[#6B7280]">
                  {formatDate(type === 'sale' ? tx.saleDate : tx.purchaseDate, timeZone)}
                  {type === 'purchase' && tx.supplier?.supplierName ? ` • ${tx.supplier.supplierName}` : ''}
                  {type === 'sale' && tx.soldBy?.fullName ? ` • ${tx.soldBy.fullName}` : ''}
                </p>
              </div>
              <div className="text-right shrink-0">
                <p className="font-bold text-[#111827]">{formatCurrency(tx.totalAmount, true, currency)}</p>
                <span className="text-[10px] uppercase text-[#6B7280]">{tx.paymentStatus}</span>
              </div>
            </div>
          ))
        )}
      </div>
    </div>
  );
}
