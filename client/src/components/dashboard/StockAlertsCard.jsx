import React from 'react';
import { AlertTriangle } from 'lucide-react';

export function StockAlertsCard({ operational, lowStockProducts = [], onViewProducts }) {
  return (
    <div className="bg-white p-5 rounded-[12px] border border-[#E5E7EB] shadow-xs space-y-3">
      <div className="flex items-center justify-between border-b border-gray-100 pb-2.5">
        <div className="flex items-center space-x-2">
          <AlertTriangle className="h-4 w-4 text-[#6B7280]" />
          <h4 className="text-xs font-bold text-[#111827] uppercase tracking-wider">Inventory Health</h4>
        </div>
        <button
          type="button"
          onClick={onViewProducts}
          className="text-xs font-medium text-blue-600 hover:underline cursor-pointer"
        >
          View Catalog
        </button>
      </div>

      <div className="grid grid-cols-3 gap-2 text-center py-1">
        <div className="p-2 rounded-lg bg-emerald-50">
          <p className="text-sm font-bold text-emerald-800">{operational?.inStockCount ?? 0}</p>
          <p className="text-[10px] text-emerald-700 font-medium">In Stock</p>
        </div>
        <div className="p-2 rounded-lg bg-amber-50">
          <p className="text-sm font-bold text-amber-800">{operational?.lowStockCount ?? 0}</p>
          <p className="text-[10px] text-amber-700 font-medium">Low Stock</p>
        </div>
        <div className="p-2 rounded-lg bg-rose-50">
          <p className="text-sm font-bold text-rose-800">{operational?.outOfStockCount ?? 0}</p>
          <p className="text-[10px] text-rose-700 font-medium">Out of Stock</p>
        </div>
      </div>

      <div className="divide-y divide-gray-100 text-xs">
        {lowStockProducts.length === 0 ? (
          <div className="p-4 text-center text-[#6B7280]">No stock alerts. All active products are healthy.</div>
        ) : (
          lowStockProducts.slice(0, 6).map((prod) => (
            <div key={prod._id} className="py-2 flex items-center justify-between">
              <div className="min-w-0 pr-2">
                <p className="font-medium text-[#111827] truncate">{prod.productName}</p>
                <p className="text-[10px] text-[#6B7280]">{prod.sku}</p>
              </div>
              <span
                className={`font-bold px-2 py-0.5 rounded text-[11px] shrink-0 ${
                  prod.stockQuantity === 0
                    ? 'bg-rose-100 text-rose-800'
                    : 'bg-amber-100 text-amber-800'
                }`}
              >
                {prod.stockQuantity} / {prod.minimumStock} {prod.unit || 'pcs'}
              </span>
            </div>
          ))
        )}
      </div>
    </div>
  );
}
