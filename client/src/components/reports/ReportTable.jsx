import React from 'react';
import { Badge } from '@/components/ui/Badge';
import { Package } from 'lucide-react';
import { formatCurrency, formatDate } from '@/utils/formatters';

/**
 * ReportTable Component
 * Multi-view table component tailored for all 6 InventIQ reporting modules with Indian Rupee (₹) and DD/MM/YYYY dates.
 */
export function ReportTable({ activeReportType, data = [] }) {
  if (!data || data.length === 0) {
    return (
      <div className="bg-white p-12 rounded-2xl border border-slate-200/80 shadow-sm text-center text-slate-400">
        <Package className="h-10 w-10 mx-auto mb-2 opacity-50 text-slate-300" />
        <p className="font-semibold text-slate-600">No report data generated</p>
        <p className="text-xs text-slate-400 mt-0.5">Try adjusting your date range or filter criteria.</p>
      </div>
    );
  }

  /* 1. SALES REPORT TABLE */
  if (activeReportType === 'sales') {
    return (
      <div className="overflow-x-auto rounded-2xl border border-slate-200/80 bg-white shadow-sm">
        <table className="w-full text-left border-collapse text-xs text-slate-600">
          <thead>
            <tr className="bg-slate-50/80 border-b border-slate-200 font-semibold text-slate-700 uppercase tracking-wider text-[11px]">
              <th className="py-3.5 px-4">Sales Invoice #</th>
              <th className="py-3.5 px-4">Sale Date</th>
              <th className="py-3.5 px-4">Staff Member</th>
              <th className="py-3.5 px-4 text-center">Items Sold</th>
              <th className="py-3.5 px-4 text-right">Total Amount (₹)</th>
              <th className="py-3.5 px-4 text-center">Payment Method</th>
              <th className="py-3.5 px-4 text-center">Status</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 font-medium">
            {data.map((sale) => (
              <tr key={sale._id} className="hover:bg-slate-50/60 transition-colors">
                <td className="py-3.5 px-4 font-mono font-bold text-slate-900">{sale.invoiceNumber}</td>
                <td className="py-3.5 px-4 text-slate-600">{formatDate(sale.saleDate)}</td>
                <td className="py-3.5 px-4 text-slate-800 font-semibold">{sale.soldBy?.fullName || 'Staff Member'}</td>
                <td className="py-3.5 px-4 text-center">{sale.items?.length || 0}</td>
                <td className="py-3.5 px-4 text-right font-bold text-emerald-700">{formatCurrency(sale.totalAmount)}</td>
                <td className="py-3.5 px-4 text-center uppercase font-semibold text-slate-600 text-[11px]">{sale.paymentMethod}</td>
                <td className="py-3.5 px-4 text-center">
                  <Badge variant={sale.paymentStatus === 'paid' ? 'success' : 'warning'} className="capitalize">
                    {sale.paymentStatus}
                  </Badge>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    );
  }

  /* 2. PURCHASE REPORT TABLE */
  if (activeReportType === 'purchases') {
    return (
      <div className="overflow-x-auto rounded-2xl border border-slate-200/80 bg-white shadow-sm">
        <table className="w-full text-left border-collapse text-xs text-slate-600">
          <thead>
            <tr className="bg-slate-50/80 border-b border-slate-200 font-semibold text-slate-700 uppercase tracking-wider text-[11px]">
              <th className="py-3.5 px-4">Purchase Invoice #</th>
              <th className="py-3.5 px-4">Supplier</th>
              <th className="py-3.5 px-4">Purchase Date</th>
              <th className="py-3.5 px-4">Purchased By</th>
              <th className="py-3.5 px-4 text-center">Items Count</th>
              <th className="py-3.5 px-4 text-right">Total Amount (₹)</th>
              <th className="py-3.5 px-4 text-center">Status</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 font-medium">
            {data.map((p) => (
              <tr key={p._id} className="hover:bg-slate-50/60 transition-colors">
                <td className="py-3.5 px-4 font-mono font-bold text-slate-900">{p.invoiceNumber}</td>
                <td className="py-3.5 px-4 font-semibold text-slate-800">{p.supplier?.supplierName || 'N/A'}</td>
                <td className="py-3.5 px-4 text-slate-600">{formatDate(p.purchaseDate)}</td>
                <td className="py-3.5 px-4 text-slate-700">{p.purchasedBy?.fullName || 'N/A'}</td>
                <td className="py-3.5 px-4 text-center">{p.items?.length || 0}</td>
                <td className="py-3.5 px-4 text-right font-bold text-slate-900">{formatCurrency(p.totalAmount)}</td>
                <td className="py-3.5 px-4 text-center">
                  <Badge variant={p.paymentStatus === 'paid' ? 'success' : 'warning'} className="capitalize">
                    {p.paymentStatus}
                  </Badge>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    );
  }

  /* 3. INVENTORY REPORT TABLE */
  if (activeReportType === 'inventory') {
    return (
      <div className="overflow-x-auto rounded-2xl border border-slate-200/80 bg-white shadow-sm">
        <table className="w-full text-left border-collapse text-xs text-slate-600">
          <thead>
            <tr className="bg-slate-50/80 border-b border-slate-200 font-semibold text-slate-700 uppercase tracking-wider text-[11px]">
              <th className="py-3.5 px-4">Product Name</th>
              <th className="py-3.5 px-4">SKU</th>
              <th className="py-3.5 px-4">Category</th>
              <th className="py-3.5 px-4 text-center">Stock Level</th>
              <th className="py-3.5 px-4 text-right">Cost Price (₹)</th>
              <th className="py-3.5 px-4 text-right">Stock Valuation (₹)</th>
              <th className="py-3.5 px-4 text-center">Status Alert</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 font-medium">
            {data.map((prod) => (
              <tr key={prod._id} className="hover:bg-slate-50/60 transition-colors">
                <td className="py-3.5 px-4 font-bold text-slate-900">{prod.productName}</td>
                <td className="py-3.5 px-4 font-mono text-slate-500">{prod.sku}</td>
                <td className="py-3.5 px-4 text-slate-700">{prod.category?.categoryName || 'Uncategorized'}</td>
                <td className="py-3.5 px-4 text-center font-bold text-slate-900">
                  {prod.stockQuantity} {prod.unit || 'pcs'}
                </td>
                <td className="py-3.5 px-4 text-right text-slate-600">{formatCurrency(prod.purchasePrice)}</td>
                <td className="py-3.5 px-4 text-right font-bold text-emerald-700">{formatCurrency(prod.inventoryValue)}</td>
                <td className="py-3.5 px-4 text-center">
                  {prod.stockStatus === 'out_of_stock' ? (
                    <span className="px-2.5 py-1 rounded-full text-[11px] font-bold bg-red-100 text-red-700 border border-red-200">
                      Out of Stock
                    </span>
                  ) : prod.stockStatus === 'low_stock' ? (
                    <span className="px-2.5 py-1 rounded-full text-[11px] font-bold bg-amber-100 text-amber-700 border border-amber-200">
                      Low Stock
                    </span>
                  ) : (
                    <span className="px-2.5 py-1 rounded-full text-[11px] font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200">
                      In Stock
                    </span>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    );
  }

  /* 4. PROFIT & LOSS REPORT TABLE */
  if (activeReportType === 'profit') {
    return (
      <div className="overflow-x-auto rounded-2xl border border-slate-200/80 bg-white shadow-sm">
        <table className="w-full text-left border-collapse text-xs text-slate-600">
          <thead>
            <tr className="bg-slate-50/80 border-b border-slate-200 font-semibold text-slate-700 uppercase tracking-wider text-[11px]">
              <th className="py-3.5 px-4">Product Line</th>
              <th className="py-3.5 px-4 text-center">Units Sold</th>
              <th className="py-3.5 px-4 text-right">Total Revenue (₹)</th>
              <th className="py-3.5 px-4 text-right">Cost of Goods Sold (₹)</th>
              <th className="py-3.5 px-4 text-right">Gross Profit (₹)</th>
              <th className="py-3.5 px-4 text-right">Profit Margin %</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 font-medium">
            {data.map((item, idx) => {
              const marginPct = item.revenue > 0 ? (item.grossProfit / item.revenue) * 100 : 0;
              return (
                <tr key={idx} className="hover:bg-slate-50/60 transition-colors">
                  <td className="py-3.5 px-4 font-bold text-slate-900">{item.productName}</td>
                  <td className="py-3.5 px-4 text-center font-bold text-slate-800">{item.unitsSold}</td>
                  <td className="py-3.5 px-4 text-right text-slate-700">{formatCurrency(item.revenue)}</td>
                  <td className="py-3.5 px-4 text-right text-slate-500">{formatCurrency(item.cost)}</td>
                  <td className="py-3.5 px-4 text-right font-bold text-emerald-600">{formatCurrency(item.grossProfit)}</td>
                  <td className="py-3.5 px-4 text-right font-bold text-purple-600">{marginPct.toFixed(1)}%</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    );
  }

  /* 5. PRODUCT PERFORMANCE REPORT TABLE */
  if (activeReportType === 'product') {
    return (
      <div className="overflow-x-auto rounded-2xl border border-slate-200/80 bg-white shadow-sm">
        <table className="w-full text-left border-collapse text-xs text-slate-600">
          <thead>
            <tr className="bg-slate-50/80 border-b border-slate-200 font-semibold text-slate-700 uppercase tracking-wider text-[11px]">
              <th className="py-3.5 px-4">Rank / Performance</th>
              <th className="py-3.5 px-4">Product Name</th>
              <th className="py-3.5 px-4">SKU</th>
              <th className="py-3.5 px-4 text-center">Units Sold</th>
              <th className="py-3.5 px-4 text-right">Revenue (₹)</th>
              <th className="py-3.5 px-4 text-right">Profit Generated (₹)</th>
              <th className="py-3.5 px-4 text-center">Remaining Stock</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 font-medium">
            {data.map((item, index) => {
              const isBestSeller = index < 3;
              return (
                <tr key={item._id} className="hover:bg-slate-50/60 transition-colors">
                  <td className="py-3.5 px-4">
                    {isBestSeller ? (
                      <span className="px-2 py-0.5 rounded-md text-[10px] font-bold bg-amber-100 text-amber-800 border border-amber-200">
                        🔥 Top #{index + 1} Best Seller
                      </span>
                    ) : (
                      <span className="text-slate-400 font-semibold text-[11px]">#{index + 1}</span>
                    )}
                  </td>
                  <td className="py-3.5 px-4 font-bold text-slate-900">{item.productName}</td>
                  <td className="py-3.5 px-4 font-mono text-slate-500">{item.sku}</td>
                  <td className="py-3.5 px-4 text-center font-bold text-slate-900">{item.unitsSold}</td>
                  <td className="py-3.5 px-4 text-right text-slate-700">{formatCurrency(item.revenue)}</td>
                  <td className="py-3.5 px-4 text-right font-bold text-emerald-600">{formatCurrency(item.profit)}</td>
                  <td className="py-3.5 px-4 text-center font-semibold text-slate-800">{item.remainingStock}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    );
  }

  /* 6. SUPPLIER REPORT TABLE */
  if (activeReportType === 'supplier') {
    return (
      <div className="overflow-x-auto rounded-2xl border border-slate-200/80 bg-white shadow-sm">
        <table className="w-full text-left border-collapse text-xs text-slate-600">
          <thead>
            <tr className="bg-slate-50/80 border-b border-slate-200 font-semibold text-slate-700 uppercase tracking-wider text-[11px]">
              <th className="py-3.5 px-4">Supplier Name</th>
              <th className="py-3.5 px-4">Contact Person</th>
              <th className="py-3.5 px-4">Phone / Email</th>
              <th className="py-3.5 px-4 text-center">Products Supplied</th>
              <th className="py-3.5 px-4 text-center">Purchase Orders</th>
              <th className="py-3.5 px-4 text-right">Total Expenditure (₹)</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 font-medium">
            {data.map((sup) => (
              <tr key={sup._id} className="hover:bg-slate-50/60 transition-colors">
                <td className="py-3.5 px-4 font-bold text-slate-900">{sup.supplierName}</td>
                <td className="py-3.5 px-4 text-slate-700">{sup.contactPerson || 'N/A'}</td>
                <td className="py-3.5 px-4 text-slate-500">{sup.phone} • {sup.email}</td>
                <td className="py-3.5 px-4 text-center font-bold text-blue-700">{sup.productsSuppliedCount || 0}</td>
                <td className="py-3.5 px-4 text-center font-bold text-purple-700">{sup.purchaseCount || 0}</td>
                <td className="py-3.5 px-4 text-right font-bold text-slate-900">{formatCurrency(sup.totalPurchasesAmount)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    );
  }

  return null;
}
