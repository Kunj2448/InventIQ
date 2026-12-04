import React from 'react';
import { ShoppingCart, CreditCard, Package, TrendingUp, AlertTriangle, Truck, IndianRupee } from 'lucide-react';
import { formatCurrency } from '@/utils/formatters';

/**
 * ReportSummaryCards Component
 * Dynamic KPI summary metrics for active report module with Indian Rupee (₹) formatting.
 */
export function ReportSummaryCards({ activeReportType, summary }) {
  if (!summary) return null;

  if (activeReportType === 'sales') {
    return (
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 mb-6">
        <div className="p-4 bg-white rounded-2xl border border-slate-200/80 shadow-sm flex items-center justify-between">
          <div>
            <span className="text-[10px] uppercase font-bold text-slate-400">Total Sales Orders</span>
            <p className="text-2xl font-bold text-slate-900 mt-0.5">{summary.totalSalesCount || 0}</p>
          </div>
          <CreditCard className="h-8 w-8 text-blue-500 opacity-80" />
        </div>

        <div className="p-4 bg-white rounded-2xl border border-slate-200/80 shadow-sm flex items-center justify-between">
          <div>
            <span className="text-[10px] uppercase font-bold text-emerald-600">Total Revenue (₹)</span>
            <p className="text-2xl font-bold text-emerald-950 mt-0.5">{formatCurrency(summary.totalRevenue)}</p>
          </div>
          <IndianRupee className="h-8 w-8 text-emerald-500 opacity-80" />
        </div>

        <div className="p-4 bg-white rounded-2xl border border-slate-200/80 shadow-sm flex items-center justify-between">
          <div>
            <span className="text-[10px] uppercase font-bold text-purple-600">Total Items Sold</span>
            <p className="text-2xl font-bold text-purple-950 mt-0.5">{summary.totalItemsSold || 0}</p>
          </div>
          <Package className="h-8 w-8 text-purple-500 opacity-80" />
        </div>

        <div className="p-4 bg-white rounded-2xl border border-slate-200/80 shadow-sm flex items-center justify-between">
          <div>
            <span className="text-[10px] uppercase font-bold text-amber-600">Avg Order Value (₹)</span>
            <p className="text-2xl font-bold text-amber-950 mt-0.5">{formatCurrency(summary.averageOrderValue)}</p>
          </div>
          <TrendingUp className="h-8 w-8 text-amber-500 opacity-80" />
        </div>
      </div>
    );
  }

  if (activeReportType === 'purchases') {
    return (
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 mb-6">
        <div className="p-4 bg-white rounded-2xl border border-slate-200/80 shadow-sm flex items-center justify-between">
          <div>
            <span className="text-[10px] uppercase font-bold text-slate-400">Total Purchase Orders</span>
            <p className="text-2xl font-bold text-slate-900 mt-0.5">{summary.totalPurchasesCount || 0}</p>
          </div>
          <ShoppingCart className="h-8 w-8 text-amber-500 opacity-80" />
        </div>

        <div className="p-4 bg-white rounded-2xl border border-slate-200/80 shadow-sm flex items-center justify-between">
          <div>
            <span className="text-[10px] uppercase font-bold text-purple-600">Total Expenditure (₹)</span>
            <p className="text-2xl font-bold text-purple-950 mt-0.5">{formatCurrency(summary.totalExpenditure)}</p>
          </div>
          <IndianRupee className="h-8 w-8 text-purple-500 opacity-80" />
        </div>

        <div className="p-4 bg-white rounded-2xl border border-slate-200/80 shadow-sm flex items-center justify-between">
          <div>
            <span className="text-[10px] uppercase font-bold text-blue-600">Total Items Purchased</span>
            <p className="text-2xl font-bold text-blue-950 mt-0.5">{summary.totalItemsPurchased || 0}</p>
          </div>
          <Package className="h-8 w-8 text-blue-500 opacity-80" />
        </div>
      </div>
    );
  }

  if (activeReportType === 'inventory') {
    return (
      <div className="grid grid-cols-1 sm:grid-cols-4 gap-4 mb-6">
        <div className="p-4 bg-white rounded-2xl border border-slate-200/80 shadow-sm flex items-center justify-between">
          <div>
            <span className="text-[10px] uppercase font-bold text-slate-400">Catalog Products</span>
            <p className="text-2xl font-bold text-slate-900 mt-0.5">{summary.totalProductsCount || 0}</p>
          </div>
          <Package className="h-8 w-8 text-blue-500 opacity-80" />
        </div>

        <div className="p-4 bg-white rounded-2xl border border-slate-200/80 shadow-sm flex items-center justify-between">
          <div>
            <span className="text-[10px] uppercase font-bold text-emerald-600">Inventory Valuation (₹)</span>
            <p className="text-2xl font-bold text-emerald-950 mt-0.5">{formatCurrency(summary.totalInventoryValue)}</p>
          </div>
          <IndianRupee className="h-8 w-8 text-emerald-500 opacity-80" />
        </div>

        <div className="p-4 bg-white rounded-2xl border border-slate-200/80 shadow-sm flex items-center justify-between">
          <div>
            <span className="text-[10px] uppercase font-bold text-amber-600">Low Stock Alerts</span>
            <p className="text-2xl font-bold text-amber-950 mt-0.5">{summary.lowStockCount || 0}</p>
          </div>
          <AlertTriangle className="h-8 w-8 text-amber-500 opacity-80" />
        </div>

        <div className="p-4 bg-white rounded-2xl border border-slate-200/80 shadow-sm flex items-center justify-between">
          <div>
            <span className="text-[10px] uppercase font-bold text-red-600">Out of Stock</span>
            <p className="text-2xl font-bold text-red-950 mt-0.5">{summary.outOfStockCount || 0}</p>
          </div>
          <AlertTriangle className="h-8 w-8 text-red-500 opacity-80" />
        </div>
      </div>
    );
  }

  if (activeReportType === 'profit') {
    return (
      <div className="grid grid-cols-1 sm:grid-cols-4 gap-4 mb-6">
        <div className="p-4 bg-white rounded-2xl border border-slate-200/80 shadow-sm flex items-center justify-between">
          <div>
            <span className="text-[10px] uppercase font-bold text-blue-600">Total Sales Revenue (₹)</span>
            <p className="text-2xl font-bold text-blue-950 mt-0.5">{formatCurrency(summary.totalRevenue)}</p>
          </div>
          <IndianRupee className="h-8 w-8 text-blue-500 opacity-80" />
        </div>

        <div className="p-4 bg-white rounded-2xl border border-slate-200/80 shadow-sm flex items-center justify-between">
          <div>
            <span className="text-[10px] uppercase font-bold text-slate-500">Cost of Goods Sold (₹)</span>
            <p className="text-2xl font-bold text-slate-800 mt-0.5">
              {summary.totalCostOfGoodsSold === null || summary.totalCostOfGoodsSold === undefined
                ? 'Unavailable'
                : formatCurrency(summary.totalCostOfGoodsSold)}
            </p>
          </div>
          <ShoppingCart className="h-8 w-8 text-slate-400 opacity-80" />
        </div>

        <div className="p-4 bg-white rounded-2xl border border-slate-200/80 shadow-sm flex items-center justify-between">
          <div>
            <span className="text-[10px] uppercase font-bold text-emerald-600">Gross Profit (₹)</span>
            <p className="text-2xl font-bold text-emerald-950 mt-0.5">
              {summary.grossProfit === null || summary.grossProfit === undefined
                ? 'Unavailable'
                : formatCurrency(summary.grossProfit)}
            </p>
          </div>
          <TrendingUp className="h-8 w-8 text-emerald-500 opacity-80" />
        </div>

        <div className="p-4 bg-white rounded-2xl border border-slate-200/80 shadow-sm flex items-center justify-between">
          <div>
            <span className="text-[10px] uppercase font-bold text-purple-600">Profit Margin</span>
            <p className="text-2xl font-bold text-purple-950 mt-0.5">{Number(summary.profitMarginPercentage || 0).toFixed(1)}%</p>
          </div>
          <TrendingUp className="h-8 w-8 text-purple-500 opacity-80" />
        </div>
      </div>
    );
  }

  if (activeReportType === 'supplier') {
    return (
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 mb-6">
        <div className="p-4 bg-white rounded-2xl border border-slate-200/80 shadow-sm flex items-center justify-between">
          <div>
            <span className="text-[10px] uppercase font-bold text-purple-600">Registered Vendors</span>
            <p className="text-2xl font-bold text-purple-950 mt-0.5">{summary.totalSuppliersCount || 0}</p>
          </div>
          <Truck className="h-8 w-8 text-purple-500 opacity-80" />
        </div>

        <div className="p-4 bg-white rounded-2xl border border-slate-200/80 shadow-sm flex items-center justify-between">
          <div>
            <span className="text-[10px] uppercase font-bold text-emerald-600">Total Purchase Expenditure (₹)</span>
            <p className="text-2xl font-bold text-emerald-950 mt-0.5">{formatCurrency(summary.totalExpenditureAcrossSuppliers)}</p>
          </div>
          <IndianRupee className="h-8 w-8 text-emerald-500 opacity-80" />
        </div>
      </div>
    );
  }

  return null;
}
