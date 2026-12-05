import React from 'react';
import {
  IndianRupee,
  TrendingUp,
  ShoppingBag,
  Package,
  CreditCard,
  Receipt,
} from 'lucide-react';
import { useAuth } from '@/context/AuthContext';
import { useDashboard } from '@/hooks/useDashboard';
import { PageHeader } from '@/components/common/PageHeader';
import { SummaryStrip } from '@/components/common/SummaryStrip';
import { ErrorCard } from '@/components/common/ErrorCard';
import { InlineAlert } from '@/components/ui/InlineAlert';
import { Badge } from '@/components/ui/Badge';
import { DashboardDateFilter } from '@/components/dashboard/DashboardDateFilter';
import { DashboardSkeleton } from '@/components/dashboard/DashboardSkeleton';
import { DataQualityIndicator } from '@/components/dashboard/DataQualityIndicator';
import { MetricCard } from '@/components/dashboard/MetricCard';
import { RevenueTrendChart } from '@/components/dashboard/RevenueTrendChart';
import { InventoryHealthCard } from '@/components/dashboard/InventoryHealthCard';
import { PaymentOverview } from '@/components/dashboard/PaymentOverview';
import { TopProductsTable } from '@/components/dashboard/TopProductsTable';
import { CategoryPerformanceChart } from '@/components/dashboard/CategoryPerformanceChart';
import { QuickActions } from '@/components/dashboard/QuickActions';
import { BusinessInsights } from '@/components/dashboard/BusinessInsights';
import { StockAlertsCard } from '@/components/dashboard/StockAlertsCard';
import { RecentTransactionsCard } from '@/components/dashboard/RecentTransactionsCard';
import { ActivityFeedCard } from '@/components/dashboard/ActivityFeedCard';
import { formatCurrency, formatPercentage, formatDateTime } from '@/utils/formatters';

export function DashboardPage() {
  const { user } = useAuth();
  const isAdmin = user?.role === 'admin';

  const {
    data,
    loading,
    isRefreshing,
    error,
    datePreset,
    setDatePreset,
    customRange,
    setCustomRange,
    lastUpdatedAt,
    refresh,
  } = useDashboard('7days');

  const meta = data?.metadata || {};
  const op = data?.operational || {};
  const fin = data?.financial || null;
  const currency = meta.currency || 'INR';
  const timeZone = meta.timeZone || 'Asia/Kolkata';

  return (
    <div className="space-y-6">
      <PageHeader
        title="Business Overview"
        description="Monitor your sales, inventory and business performance."
        status={
          isRefreshing ? (
            <Badge variant="info">Refreshing...</Badge>
          ) : lastUpdatedAt ? (
            <span className="text-xs text-muted-foreground">
              Updated {formatDateTime(lastUpdatedAt, timeZone)}
            </span>
          ) : null
        }
        action={
          <DashboardDateFilter
            datePreset={datePreset}
            onPresetChange={setDatePreset}
            customRange={customRange}
            onCustomRangeChange={setCustomRange}
            onRefresh={refresh}
            loading={loading || isRefreshing}
          />
        }
      />

      {error && !data && (
        <ErrorCard
          title="Unable to load dashboard analytics"
          message={error}
          onRetry={refresh}
        />
      )}

      {error && data && (
        <InlineAlert variant="warning" title="Could not refresh latest metrics">
          <p>{error} Showing your most recently loaded data.</p>
        </InlineAlert>
      )}

      {loading && !data ? (
        <DashboardSkeleton isAdmin={isAdmin} />
      ) : data ? (
        <div className="space-y-6">
          {isAdmin && (
            <DataQualityIndicator
              hasUnverifiedCost={Boolean(meta.hasUnverifiedCost)}
              unverifiedSalesCount={meta.unverifiedSalesCount || 0}
            />
          )}

          {/* Primary Unified Financial / Operational Overview Strip */}
          {isAdmin && fin ? (
            <SummaryStrip
              ariaLabel="Financial and business KPIs"
              items={[
                {
                  label: 'Net Sales (Excl. Tax)',
                  value: formatCurrency(fin.periodNetSalesExclTax, true, currency),
                  growthPct: op.salesGrowthPct,
                  subtitle: `Payable (incl. tax): ${formatCurrency(
                    fin.periodTotalPayable,
                    true,
                    currency
                  )} · ${op.periodSalesCount || 0} orders`,
                },
                {
                  label: 'Gross Profit',
                  value:
                    fin.periodGrossProfit === null
                      ? 'Unavailable'
                      : formatCurrency(fin.periodGrossProfit, true, currency),
                  growthPct: fin.profitGrowthPct,
                  tone: 'success',
                  subtitle:
                    fin.periodGrossMarginPct === null
                      ? 'Margin: Unavailable (unverified cost)'
                      : `Gross Margin: ${formatPercentage(fin.periodGrossMarginPct)}`,
                },
                {
                  label: 'Purchase Expenditure',
                  value: formatCurrency(fin.periodPurchasesAmount, true, currency),
                  subtitle: `${fin.periodPurchasesCount || 0} orders · Today: ${formatCurrency(
                    fin.todayPurchasesAmount,
                    true,
                    currency
                  )}`,
                },
                {
                  label: 'Inventory Cost Value',
                  value: formatCurrency(fin.inventoryCostValue, true, currency),
                  subtitle: `Retail Value: ${formatCurrency(
                    fin.inventoryRetailValue,
                    true,
                    currency
                  )} · ${op.totalActiveProducts || 0} SKUs`,
                },
              ]}
            />
          ) : (
            <SummaryStrip
              ariaLabel="Operational sales and inventory KPIs"
              items={[
                {
                  label: 'My Sales (Today)',
                  value: formatCurrency(op.todaySalesRevenue, true, currency),
                  subtitle: `${op.todaySalesCount || 0} completed orders today`,
                },
                {
                  label: 'My Period Sales',
                  value: formatCurrency(op.periodSalesRevenue, true, currency),
                  growthPct: op.salesGrowthPct,
                  subtitle: `${op.periodSalesCount || 0} orders · ${op.periodUnitsSold || 0} units sold`,
                },
                {
                  label: 'Average Order Value',
                  value: formatCurrency(op.averageOrderValue, true, currency),
                  subtitle: `Across ${op.periodSalesCount || 0} completed bills`,
                },
                {
                  label: 'Catalog Stock',
                  value: op.totalActiveProducts ?? 0,
                  subtitle: `${op.lowStockCount || 0} low stock · ${op.outOfStockCount || 0} out of stock`,
                },
              ]}
            />
          )}

          {/* Primary Visualization & Inventory Health Row */}
          <section
            aria-label="Trend analytics and inventory health"
            className="grid grid-cols-1 xl:grid-cols-12 gap-5"
          >
            <div className="xl:col-span-8">
              <RevenueTrendChart
                data={data?.charts?.salesPurchaseTrend || []}
                isAdmin={isAdmin}
                currency={currency}
                granularity={meta.granularity || 'day'}
              />
            </div>
            <div className="xl:col-span-4">
              <InventoryHealthCard
                operational={op}
                financial={fin}
                isAdmin={isAdmin}
                currency={currency}
              />
            </div>
          </section>

          {/* Admin Financial Breakdown & Category Performance */}
          {isAdmin && fin && (
            <section
              aria-label="Receivables and category performance"
              className="grid grid-cols-1 lg:grid-cols-12 gap-5"
            >
              <div className="lg:col-span-6">
                <PaymentOverview financial={fin} currency={currency} />
              </div>
              <div className="lg:col-span-6">
                <CategoryPerformanceChart
                  categories={data?.charts?.categoryBreakdown || []}
                  currency={currency}
                />
              </div>
            </section>
          )}

          {/* Product Performance & Rule-Based Insights */}
          <section
            aria-label="Product performance and operational insights"
            className="grid grid-cols-1 lg:grid-cols-12 gap-5"
          >
            <div className="lg:col-span-7">
              <TopProductsTable
                topByRevenue={data?.productPerformance?.topByRevenue || []}
                topByQuantity={data?.productPerformance?.topByQuantity || []}
                isAdmin={isAdmin}
                currency={currency}
              />
            </div>
            <div className="lg:col-span-5">
              <BusinessInsights data={data} isAdmin={isAdmin} currency={currency} />
            </div>
          </section>

          {/* Role-Specific Quick Actions */}
          <QuickActions isAdmin={isAdmin} />

          {/* Operational Alerts, Recent Transactions & Activity */}
          <section
            aria-label="Stock alerts, recent transactions, and activity"
            className="grid grid-cols-1 lg:grid-cols-12 gap-5"
          >
            <div className="lg:col-span-4">
              <StockAlertsCard lowStockProducts={data?.lowStockProducts || []} />
            </div>
            <div className="lg:col-span-4">
              <RecentTransactionsCard
                title={isAdmin ? 'Recent Sales' : 'My Recent Sales'}
                items={data?.recentSales || []}
                type="sale"
                currency={currency}
                timeZone={timeZone}
              />
            </div>
            {isAdmin ? (
              <div className="lg:col-span-4">
                <RecentTransactionsCard
                  title="Recent Purchases"
                  items={data?.recentPurchases || []}
                  type="purchase"
                  currency={currency}
                  timeZone={timeZone}
                />
              </div>
            ) : (
              <div className="lg:col-span-4">
                <ActivityFeedCard
                  activities={data?.recentActivities || []}
                  timeZone={timeZone}
                  isAdmin={false}
                />
              </div>
            )}
          </section>

          {isAdmin && (
            <ActivityFeedCard
              activities={data?.recentActivities || []}
              timeZone={timeZone}
              isAdmin={true}
            />
          )}
        </div>
      ) : null}
    </div>
  );
}

export default DashboardPage;
