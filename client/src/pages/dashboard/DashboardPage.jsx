import React from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Package,
  ShoppingCart,
  IndianRupee,
  TrendingUp,
  AlertTriangle,
  Truck,
  Users,
  Layers,
  Receipt,
  Plus,
} from 'lucide-react';
import { PageContainer } from '@/components/common/PageContainer';
import { ErrorCard } from '@/components/common/ErrorCard';
import { SkeletonCard, SkeletonTable } from '@/components/ui/Skeleton';
import { DashboardDateFilter } from '@/components/dashboard/DashboardDateFilter';
import { MetricCard } from '@/components/dashboard/MetricCard';
import { TrendChartCard } from '@/components/dashboard/TrendChartCard';
import { StockAlertsCard } from '@/components/dashboard/StockAlertsCard';
import { RecentTransactionsCard } from '@/components/dashboard/RecentTransactionsCard';
import { ActivityFeedCard } from '@/components/dashboard/ActivityFeedCard';
import { useDashboard } from '@/hooks/useDashboard';
import { useAuth } from '@/context/AuthContext';
import { formatCurrency, formatPercentage, formatDateTime } from '@/utils/formatters';

export function DashboardPage() {
  const navigate = useNavigate();
  const { user, isAdmin } = useAuth();
  const {
    data,
    loading,
    error,
    datePreset,
    setDatePreset,
    customRange,
    setCustomRange,
    lastUpdatedAt,
    refresh,
  } = useDashboard('7days');

  const currency = data?.metadata?.currency || 'INR';
  const timeZone = data?.metadata?.timeZone || 'Asia/Kolkata';
  const operational = data?.operational || {};
  const financial = data?.financial || {};
  const business = data?.business || {};

  return (
    <div className="min-h-screen bg-[#F8FAFC] pb-12">
      <PageContainer>
        {/* HEADER SECTION */}
        <div className="mb-6 pt-2 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4 border-b border-[#E5E7EB] pb-5">
          <div>
            <h1 className="text-[28px] sm:text-[32px] font-bold text-[#111827] tracking-tight leading-tight">
              Dashboard Overview
            </h1>
            <p className="text-xs sm:text-sm text-[#6B7280] mt-1 flex items-center flex-wrap gap-2">
              <span>
                Welcome back, <strong className="text-[#111827]">{user?.fullName || 'User'}</strong>
              </span>
              <span className="inline-block px-2 py-0.5 text-[10px] uppercase font-bold rounded bg-slate-200 text-slate-800">
                {user?.role || 'staff'}
              </span>
              {lastUpdatedAt && (
                <span className="text-[11px] text-[#6B7280]">
                  • Last updated: {formatDateTime(lastUpdatedAt, timeZone)} ({timeZone})
                </span>
              )}
            </p>
          </div>

          <DashboardDateFilter
            datePreset={datePreset}
            onPresetChange={setDatePreset}
            customRange={customRange}
            onCustomRangeChange={setCustomRange}
            onRefresh={refresh}
            loading={loading}
          />
        </div>

        {/* QUICK ACTIONS */}
        <div className="mb-6 flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => navigate('/sales')}
            className="inline-flex items-center space-x-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg bg-[#111827] text-white hover:bg-slate-800 cursor-pointer"
          >
            <Plus className="h-3.5 w-3.5" />
            <span>New Sale (POS)</span>
          </button>
          {isAdmin && (
            <button
              type="button"
              onClick={() => navigate('/purchases')}
              className="inline-flex items-center space-x-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg bg-white border border-slate-200 text-[#111827] hover:bg-slate-50 cursor-pointer"
            >
              <ShoppingCart className="h-3.5 w-3.5" />
              <span>Record Purchase</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => navigate('/products')}
            className="inline-flex items-center space-x-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg bg-white border border-slate-200 text-[#111827] hover:bg-slate-50 cursor-pointer"
          >
            <Package className="h-3.5 w-3.5" />
            <span>View Products</span>
          </button>
        </div>

        {/* ERROR STATE */}
        {error && !loading && (
          <ErrorCard
            title="Unable to load dashboard analytics"
            message={error}
            onRetry={refresh}
          />
        )}

        {/* LOADING STATE */}
        {loading && !data && (
          <div className="space-y-6">
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              <SkeletonCard />
              <SkeletonCard />
              <SkeletonCard />
              <SkeletonCard />
            </div>
            <SkeletonTable rows={5} columns={4} />
          </div>
        )}

        {/* REAL DATABASE CONTENT */}
        {!error && data && (
          <div className="space-y-6">
            {/* HISTORICAL COST COMPLETENESS NOTICE (Admin) */}
            {isAdmin && financial.hasUnverifiedCost && (
              <div
                role="status"
                className="p-3.5 rounded-lg bg-amber-50 border border-amber-200 text-amber-900 text-xs flex items-center space-x-2"
              >
                <AlertTriangle className="h-4 w-4 shrink-0 text-amber-700" />
                <span>
                  Historical cost information is unavailable for {financial.unverifiedSalesCount}{' '}
                  legacy transaction(s) in this period. Gross profit and margin are marked as
                  Unavailable rather than estimated.
                </span>
              </div>
            )}

            {/* KPI CARDS */}
            {isAdmin ? (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                <MetricCard
                  title="Period Sales Revenue"
                  value={formatCurrency(operational.periodSalesRevenue, true, currency)}
                  subtitle={`${operational.periodSalesCount} completed sale(s) • Today: ${formatCurrency(operational.todaySalesRevenue, true, currency)}`}
                  growthPct={operational.salesGrowthPct}
                  icon={IndianRupee}
                />
                <MetricCard
                  title="Period Gross Profit"
                  value={
                    financial.hasUnverifiedCost
                      ? 'Unavailable'
                      : formatCurrency(financial.periodGrossProfit, true, currency)
                  }
                  subtitle={
                    financial.hasUnverifiedCost
                      ? 'Missing historical cost data'
                      : `Margin: ${formatPercentage(financial.periodGrossMarginPct)} • COGS: ${formatCurrency(financial.periodCogs, true, currency)}`
                  }
                  growthPct={financial.profitGrowthPct}
                  icon={TrendingUp}
                />
                <MetricCard
                  title="Period Procurement"
                  value={formatCurrency(financial.periodPurchasesAmount, true, currency)}
                  subtitle={`${financial.periodPurchasesCount} purchase(s) • Today: ${formatCurrency(financial.todayPurchasesAmount, true, currency)}`}
                  icon={ShoppingCart}
                />
                <MetricCard
                  title="Inventory Cost Valuation"
                  value={formatCurrency(financial.inventoryCostValue, true, currency)}
                  subtitle={`Retail Value: ${formatCurrency(financial.inventoryRetailValue, true, currency)}`}
                  icon={Package}
                />
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                <MetricCard
                  title="Your Today's Sales"
                  value={formatCurrency(operational.todaySalesRevenue, true, currency)}
                  subtitle={`${operational.todaySalesCount} completed sale(s) today`}
                  icon={Receipt}
                />
                <MetricCard
                  title="Your Period Sales"
                  value={formatCurrency(operational.periodSalesRevenue, true, currency)}
                  subtitle={`${operational.periodSalesCount} sale(s) • ${operational.periodUnitsSold} units`}
                  growthPct={operational.salesGrowthPct}
                  icon={TrendingUp}
                />
                <MetricCard
                  title="Active Catalog Products"
                  value={operational.totalActiveProducts ?? 0}
                  subtitle={`${operational.inStockCount ?? 0} healthy in stock`}
                  icon={Package}
                />
                <MetricCard
                  title="Stock Alerts"
                  value={(operational.lowStockCount || 0) + (operational.outOfStockCount || 0)}
                  subtitle={`${operational.lowStockCount || 0} low • ${operational.outOfStockCount || 0} out of stock`}
                  icon={AlertTriangle}
                />
              </div>
            )}

            {/* CHARTS & SNAPSHOT */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
              <div className={isAdmin ? 'lg:col-span-8' : 'lg:col-span-12'}>
                <TrendChartCard
                  data={data.charts?.salesPurchaseTrend || []}
                  isAdmin={isAdmin}
                  currency={currency}
                />
              </div>

              {isAdmin && (
                <div className="lg:col-span-4 bg-white p-5 rounded-[12px] border border-[#E5E7EB] shadow-xs space-y-3">
                  <div className="border-b border-gray-100 pb-2.5">
                    <h3 className="text-base font-bold text-[#111827]">Business Snapshot</h3>
                    <p className="text-xs text-[#6B7280]">Verified database counts & receivables</p>
                  </div>
                  <div className="divide-y divide-gray-100 text-xs">
                    <div className="py-2.5 flex items-center justify-between">
                      <span className="flex items-center space-x-2 text-[#111827]">
                        <Receipt className="h-4 w-4 text-[#6B7280]" />
                        <span>Today's Completed Sales</span>
                      </span>
                      <span className="font-bold text-[#111827]">{operational.todaySalesCount}</span>
                    </div>
                    <div className="py-2.5 flex items-center justify-between">
                      <span className="flex items-center space-x-2 text-[#111827]">
                        <Layers className="h-4 w-4 text-[#6B7280]" />
                        <span>Active Categories</span>
                      </span>
                      <span className="font-bold text-[#111827]">{business.activeCategories ?? 0}</span>
                    </div>
                    <div className="py-2.5 flex items-center justify-between">
                      <span className="flex items-center space-x-2 text-[#111827]">
                        <Truck className="h-4 w-4 text-[#6B7280]" />
                        <span>Active Suppliers</span>
                      </span>
                      <span className="font-bold text-[#111827]">{business.activeSuppliers ?? 0}</span>
                    </div>
                    <div className="py-2.5 flex items-center justify-between">
                      <span className="flex items-center space-x-2 text-[#111827]">
                        <Users className="h-4 w-4 text-[#6B7280]" />
                        <span>Active Staff & Admins</span>
                      </span>
                      <span className="font-bold text-[#111827]">{business.activeStaff ?? 0}</span>
                    </div>
                    <div className="py-2.5 flex items-center justify-between">
                      <span className="text-[#6B7280]">Collected vs Outstanding</span>
                      <span className="font-semibold text-[#111827]">
                        {formatCurrency(financial.periodCollectedAmount, false, currency)} /{' '}
                        {formatCurrency(financial.periodOutstandingAmount, false, currency)}
                      </span>
                    </div>
                  </div>
                </div>
              )}
            </div>

            {/* TOP PRODUCTS & CATEGORY BREAKDOWN */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              <div className="bg-white p-5 rounded-[12px] border border-[#E5E7EB] shadow-xs space-y-3">
                <div className="border-b border-gray-100 pb-2.5">
                  <h4 className="text-xs font-bold text-[#111827] uppercase tracking-wider">
                    Top Selling Products (Period)
                  </h4>
                </div>
                <div className="divide-y divide-gray-100 text-xs">
                  {(data.productPerformance?.topByRevenue || []).length === 0 ? (
                    <div className="p-4 text-center text-[#6B7280]">No product sales in this period.</div>
                  ) : (
                    data.productPerformance.topByRevenue.map((item) => (
                      <div key={item._id} className="py-2 flex items-center justify-between">
                        <div>
                          <p className="font-medium text-[#111827]">{item.productName}</p>
                          <p className="text-[10px] text-[#6B7280]">
                            {item.sku} • {item.unitsSold} sold
                          </p>
                        </div>
                        <div className="text-right">
                          <p className="font-bold text-[#111827]">
                            {formatCurrency(item.revenue, true, currency)}
                          </p>
                          {isAdmin && (
                            <p className="text-[10px] text-[#6B7280]">
                              Profit:{' '}
                              {item.grossProfit === null
                                ? 'Unavailable'
                                : formatCurrency(item.grossProfit, true, currency)}
                            </p>
                          )}
                        </div>
                      </div>
                    ))
                  )}
                </div>
              </div>

              <div className="bg-white p-5 rounded-[12px] border border-[#E5E7EB] shadow-xs space-y-3">
                <div className="border-b border-gray-100 pb-2.5">
                  <h4 className="text-xs font-bold text-[#111827] uppercase tracking-wider">
                    Category Distribution (Current Catalog)
                  </h4>
                </div>
                <div className="divide-y divide-gray-100 text-xs">
                  {(data.charts?.categoryBreakdown || []).length === 0 ? (
                    <div className="p-4 text-center text-[#6B7280]">No active categories found.</div>
                  ) : (
                    data.charts.categoryBreakdown.map((cat) => (
                      <div key={cat._id} className="py-2 flex items-center justify-between">
                        <div>
                          <p className="font-medium text-[#111827]">{cat.categoryName}</p>
                          <p className="text-[10px] text-[#6B7280]">{cat.productCount} products</p>
                        </div>
                        {isAdmin && (
                          <span className="font-semibold text-[#111827]">
                            {formatCurrency(cat.inventoryRetailValue, false, currency)}
                          </span>
                        )}
                      </div>
                    ))
                  )}
                </div>
              </div>
            </div>

            {/* STOCK ALERTS, RECENT TRANSACTIONS & ACTIVITY FEED */}
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
              <StockAlertsCard
                operational={operational}
                lowStockProducts={data.lowStockProducts || []}
                onViewProducts={() => navigate('/products')}
              />
              <RecentTransactionsCard
                title={isAdmin ? 'Recent Sales' : 'Your Recent Sales'}
                items={data.recentSales || []}
                type="sale"
                currency={currency}
                timeZone={timeZone}
              />
              {isAdmin ? (
                <RecentTransactionsCard
                  title="Recent Purchases"
                  items={data.recentPurchases || []}
                  type="purchase"
                  currency={currency}
                  timeZone={timeZone}
                />
              ) : (
                <ActivityFeedCard activities={data.recentActivities || []} timeZone={timeZone} />
              )}
            </div>

            {isAdmin && (
              <ActivityFeedCard activities={data.recentActivities || []} timeZone={timeZone} />
            )}
          </div>
        )}
      </PageContainer>
    </div>
  );
}
