import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ShoppingCart, ArrowUpRight, Plus, PackagePlus, Truck, UserPlus } from 'lucide-react';
import { useAuth } from '@/context/AuthContext';
import api from '@/services/api';
import { useDashboard } from '@/hooks/useDashboard';
import { ErrorCard } from '@/components/common/ErrorCard';
import { InlineAlert } from '@/components/ui/InlineAlert';
import { Button } from '@/components/ui/Button';
import { MetricDisplay } from '@/components/ui/MetricDisplay';
import { SegmentedControl } from '@/components/ui/SegmentedControl';
import { DashboardDateFilter } from '@/components/dashboard/DashboardDateFilter';
import { DashboardSkeleton } from '@/components/dashboard/DashboardSkeleton';
import { DataQualityIndicator } from '@/components/dashboard/DataQualityIndicator';
import { RevenueTrendChart } from '@/components/dashboard/RevenueTrendChart';
import { InventoryHealthCard } from '@/components/dashboard/InventoryHealthCard';
import { PaymentOverview } from '@/components/dashboard/PaymentOverview';
import { TopProductsTable } from '@/components/dashboard/TopProductsTable';
import { CategoryPerformanceChart } from '@/components/dashboard/CategoryPerformanceChart';
import { BusinessInsights } from '@/components/dashboard/BusinessInsights';
import { RecentTransactionsCard } from '@/components/dashboard/RecentTransactionsCard';
import { ActivityFeedCard } from '@/components/dashboard/ActivityFeedCard';
import { formatCurrency, formatPercentage, formatDateTime, formatCount } from '@/utils/formatters';

export function DashboardPage() {
  const { user, workspace, isAdmin: authIsAdmin, hasPermission } = useAuth();
  const isAdmin = authIsAdmin !== undefined ? authIsAdmin : user?.role === 'admin';
  const canOperatePos =
    isAdmin || (typeof hasPermission === 'function' ? hasPermission('pos:operate') : true);
  const [ledgerTab, setLedgerTab] = useState('sales');
  const [opsTab, setOpsTab] = useState('activity');
  const [pendingRequestsCount, setPendingRequestsCount] = useState(0);

  useEffect(() => {
    let active = true;
    if (!isAdmin) return undefined;
    api
      .get('/company/connection-requests', { params: { status: 'pending', limit: 1 } })
      .then((res) => {
        if (!active) return;
        const payload = res?.data?.data || res?.data || {};
        const total =
          payload?.pagination?.total ??
          (Array.isArray(payload?.requests) ? payload.requests.length : 0);
        setPendingRequestsCount(Number(total || 0));
      })
      .catch(() => {});
    const canBrowseProducts =
    isAdmin || (typeof hasPermission === 'function' ? hasPermission('products:read') : false);
  const canViewSales =
    isAdmin ||
    (typeof hasPermission === 'function'
      ? hasPermission('sales:read_own') || hasPermission('sales:read_all')
      : true);
  const canViewNotifications = canOperatePos || canBrowseProducts || canViewSales;
  const canViewInventory =
    isAdmin ||
    canBrowseProducts ||
    (typeof hasPermission === 'function' ? hasPermission('inventory:read') : false);

  return () => {
      active = false;
    };
  }, [isAdmin]);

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

  const canBrowseProducts =
    isAdmin || (typeof hasPermission === 'function' ? hasPermission('products:read') : false);
  const canViewSales =
    isAdmin ||
    (typeof hasPermission === 'function'
      ? hasPermission('sales:read_own') || hasPermission('sales:read_all')
      : true);
  const canViewNotifications = canOperatePos || canBrowseProducts || canViewSales;
  const canViewInventory =
    isAdmin ||
    canBrowseProducts ||
    (typeof hasPermission === 'function' ? hasPermission('inventory:read') : false);

  return (
    <div className="space-y-5 max-w-[1440px] mx-auto">
      {/* Contextual Business Overview Header */}
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2.5">
            <h1 className="text-xl font-semibold tracking-tight text-foreground">
              {isAdmin ? 'Business Overview' : 'Staff Operations'}
            </h1>
            {workspace?.companyName && (
              <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-[5px] border border-border bg-surface text-xs font-medium text-foreground">
                <span>{workspace.companyName}</span>
                {workspace.publicCompanyId && (
                  <span className="font-mono text-[11px] text-muted-foreground">
                    {workspace.publicCompanyId}
                  </span>
                )}
              </span>
            )}
            {isAdmin &&
              data &&
              !meta.hasUnverifiedCost &&
              (Number(op.periodSalesCount || 0) > 0 || Number(op.totalActiveProducts || 0) > 0) && (
                <DataQualityIndicator
                  hasUnverifiedCost={false}
                  unverifiedSalesCount={0}
                  compactWhenVerified
                />
              )}
          </div>
          <p className="text-xs text-muted-foreground">
            {isAdmin
              ? 'Selected-period financial performance and live inventory health'
              : `Signed in as ${user?.fullName || 'Staff'} · Personal shift sales and stock alerts`}
            {lastUpdatedAt ? ` · Updated ${formatDateTime(lastUpdatedAt, timeZone)}` : ''}
            {isRefreshing ? ' · Refreshing...' : ''}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <DashboardDateFilter
            datePreset={datePreset}
            onPresetChange={setDatePreset}
            customRange={customRange}
            onCustomRangeChange={setCustomRange}
            onRefresh={refresh}
            loading={loading || isRefreshing}
          />
          {canOperatePos && (
            <Link to="/pos">
              <Button variant="primary" size="sm" className="h-9">
                <ShoppingCart className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Open POS</span>
              </Button>
            </Link>
          )}
        </div>
      </div>

      {!isAdmin && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-[8px] border border-border bg-surface px-3.5 py-2.5">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs font-medium text-muted-foreground mr-1">Quick Actions:</span>
            {canBrowseProducts && (
              <Link to="/products">
                <Button type="button" variant="outline" size="sm" className="h-7 text-xs">
                  Browse Products
                </Button>
              </Link>
            )}
            {canViewSales && (
              <Link to="/sales">
                <Button type="button" variant="outline" size="sm" className="h-7 text-xs">
                  View My Sales
                </Button>
              </Link>
            )}
            {canViewNotifications && (
              <Link to="/notifications">
                <Button type="button" variant="outline" size="sm" className="h-7 text-xs">
                  View Notifications
                </Button>
              </Link>
            )}
            <Link to="/staff/company">
              <Button type="button" variant="outline" size="sm" className="h-7 text-xs">
                My Company
              </Button>
            </Link>
          </div>
          {workspace?.employeeId && (
            <span className="text-[11px] font-mono text-muted-foreground">
              Employee ID: {workspace.employeeId}
            </span>
          )}
        </div>
      )}

      {isAdmin && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-[8px] border border-border bg-surface px-3.5 py-2.5">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs font-medium text-muted-foreground mr-1">Quick Actions:</span>
            <Link to="/pos">
              <Button type="button" variant="outline" size="sm" className="h-7 text-xs">
                <ShoppingCart className="h-3 w-3 mr-1" /> New Sale
              </Button>
            </Link>
            <Link to="/products/new">
              <Button type="button" variant="outline" size="sm" className="h-7 text-xs">
                <Plus className="h-3 w-3 mr-1" /> Add Product
              </Button>
            </Link>
            <Link to="/purchases/new">
              <Button type="button" variant="outline" size="sm" className="h-7 text-xs">
                <PackagePlus className="h-3 w-3 mr-1" /> Record Purchase
              </Button>
            </Link>
            <Link to="/suppliers">
              <Button type="button" variant="outline" size="sm" className="h-7 text-xs">
                <Truck className="h-3 w-3 mr-1" /> Add Supplier
              </Button>
            </Link>
            <Link to="/company/requests">
              <Button type="button" variant="outline" size="sm" className="h-7 text-xs">
                <UserPlus className="h-3 w-3 mr-1" />
                Review Staff Requests
                {pendingRequestsCount > 0 ? ` (${pendingRequestsCount})` : ''}
              </Button>
            </Link>
          </div>
        </div>
      )}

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
        isAdmin && fin ? (
          /* ================= ADMIN ASYMMETRIC BI WORKSPACE ================= */
          <div className="space-y-4">
            {meta.hasUnverifiedCost && (
              <DataQualityIndicator
                hasUnverifiedCost={true}
                unverifiedSalesCount={meta.unverifiedSalesCount || 0}
              />
            )}

            {Number(op.totalActiveProducts || 0) === 0 && Number(op.periodSalesCount || 0) === 0 && (
              <section
                aria-label="New company setup checklist"
                className="rounded-[8px] border border-border bg-surface p-4 space-y-3"
              >
                <div>
                  <h2 className="text-sm font-semibold text-foreground">
                    Set up {workspace?.companyName || 'your company'} workspace
                  </h2>
                  <p className="text-xs text-muted-foreground mt-0.5">
                    Start recording real inventory and transactions. No sample data has been added.
                  </p>
                </div>
                <div className="flex flex-wrap gap-2">
                  <Link to="/categories">
                    <Button type="button" variant="outline" size="sm" className="h-8 text-xs">
                      Add your first category
                    </Button>
                  </Link>
                  <Link to="/suppliers">
                    <Button type="button" variant="outline" size="sm" className="h-8 text-xs">
                      Add a supplier
                    </Button>
                  </Link>
                  <Link to="/products/new">
                    <Button type="button" variant="primary" size="sm" className="h-8 text-xs">
                      Add your first product
                    </Button>
                  </Link>
                  <Link to="/company/connection-id">
                    <Button type="button" variant="outline" size="sm" className="h-8 text-xs">
                      Invite or connect staff
                    </Button>
                  </Link>
                  <Link to="/pos">
                    <Button type="button" variant="outline" size="sm" className="h-8 text-xs">
                      Complete your first sale
                    </Button>
                  </Link>
                </div>
              </section>
            )}

            {/* Row 1: Unified Financial Ledger (8 cols) + Live Inventory Health (4 cols) */}
            <div className="grid grid-cols-1 xl:grid-cols-12 gap-4 items-stretch">
              <section
                aria-label="Financial performance overview"
                className="xl:col-span-8 rounded-[8px] border border-border bg-surface overflow-hidden flex flex-col"
              >
                <div className="grid grid-cols-1 md:grid-cols-3 divide-y md:divide-y-0 md:divide-x divide-border border-b border-border">
                  <div className="p-4 sm:p-5 min-w-0">
                    <MetricDisplay
                      size="hero"
                      label="Net Sales (Excl. Tax)"
                      meta={formatCount(op.periodSalesCount, 'invoice')}
                      value={formatCurrency(fin.periodNetSalesExclTax, true, currency)}
                      deltaPct={op.salesGrowthPct}
                      deltaLabel={`Payable: ${formatCurrency(fin.periodTotalPayable, true, currency)}`}
                    />
                  </div>
                  <div className="p-4 sm:p-5 min-w-0">
                    <MetricDisplay
                      size="md"
                      label="Gross Profit"
                      tone={fin.periodGrossProfit === null ? 'warning' : 'positive'}
                      value={
                        fin.periodGrossProfit === null
                          ? 'Unavailable'
                          : formatCurrency(fin.periodGrossProfit, true, currency)
                      }
                      deltaPct={fin.profitGrowthPct}
                      deltaLabel={
                        fin.periodGrossMarginPct === null
                          ? 'Unverified historical cost'
                          : `Margin: ${formatPercentage(fin.periodGrossMarginPct)}`
                      }
                    />
                  </div>
                  <div className="p-4 sm:p-5">
                    <MetricDisplay
                      size="md"
                      label="Amount Collected"
                      meta={formatCount(op.periodSalesCount, 'bill')}
                      value={formatCurrency(fin.periodCollectedAmount, true, currency)}
                      deltaLabel={`Receivables: ${formatCurrency(
                        fin.periodOutstandingAmount,
                        true,
                        currency
                      )} · Against period invoices`}
                    />
                  </div>
                </div>

                <div className="px-4 sm:px-5 py-2.5 border-b border-border bg-muted/20 flex flex-wrap items-center justify-between gap-2 text-xs tabular-nums">
                  <span className="text-muted-foreground">
                    Purchase Expenditure (Period):{' '}
                    <strong className="text-foreground font-semibold">
                      {formatCurrency(fin.periodPurchasesAmount, true, currency)}
                    </strong>{' '}
                    ({formatCount(fin.periodPurchasesCount, 'receipt')})
                  </span>
                  <span className="text-muted-foreground">
                    Today:{' '}
                    <strong className="text-foreground font-semibold">
                      {formatCurrency(fin.todayPurchasesAmount, true, currency)}
                    </strong>
                  </span>
                </div>

                <div className="flex-1">
                  <RevenueTrendChart
                    embedded
                    data={data?.charts?.salesPurchaseTrend || []}
                    isAdmin={true}
                    currency={currency}
                    granularity={meta.granularity || 'day'}
                  />
                </div>
              </section>

              <div className="xl:col-span-4">
                <InventoryHealthCard
                  operational={op}
                  financial={fin}
                  lowStockProducts={data?.lowStockProducts || []}
                  isAdmin={true}
                  currency={currency}
                />
              </div>
            </div>

            {/* Row 2: Top Performing Products (7 cols) + Clickable Sales/Purchases Ledger (5 cols) */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-stretch">
              <div className="lg:col-span-7">
                <TopProductsTable
                  topByRevenue={data?.productPerformance?.topByRevenue || []}
                  topByQuantity={data?.productPerformance?.topByQuantity || []}
                  isAdmin={true}
                  currency={currency}
                />
              </div>

              <section className="lg:col-span-5 rounded-[8px] border border-border bg-surface flex flex-col overflow-hidden">
                <div className="px-4 py-3 border-b border-border flex items-center justify-between gap-2">
                  <SegmentedControl
                    size="sm"
                    value={ledgerTab}
                    onChange={setLedgerTab}
                    ariaLabel="Recent ledger view"
                    options={[
                      { value: 'sales', label: 'Recent Sales' },
                      { value: 'purchases', label: 'Recent Purchases' },
                    ]}
                  />
                  <Link
                    to={ledgerTab === 'sales' ? '/sales' : '/purchases'}
                    className="inline-flex items-center gap-1 text-xs font-medium text-primary hover:underline"
                  >
                    <span>View all</span>
                    <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
                  </Link>
                </div>
                <div className="flex-1">
                  <RecentTransactionsCard
                    embedded
                    items={ledgerTab === 'sales' ? data?.recentSales || [] : data?.recentPurchases || []}
                    type={ledgerTab === 'sales' ? 'sale' : 'purchase'}
                    currency={currency}
                    timeZone={timeZone}
                  />
                </div>
              </section>
            </div>

            {/* Row 3: Payment & Category Breakdown (6 cols) + Insights / Activity Feed (6 cols) */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-stretch">
              <div className="lg:col-span-6 grid grid-cols-1 gap-4">
                <PaymentOverview financial={fin} currency={currency} />
                <CategoryPerformanceChart
                  categories={data?.charts?.categoryBreakdown || []}
                  currency={currency}
                />
              </div>

              <div className="lg:col-span-6 flex flex-col gap-4">
                <div className="flex items-center justify-between">
                  <SegmentedControl
                    size="sm"
                    value={opsTab}
                    onChange={setOpsTab}
                    ariaLabel="Operational feed view"
                    options={[
                      { value: 'activity', label: 'Activity Feed' },
                      { value: 'insights', label: 'Business Insights' },
                    ]}
                  />
                </div>
                <div className="flex-1">
                  {opsTab === 'activity' ? (
                    <ActivityFeedCard
                      activities={data?.recentActivities || []}
                      timeZone={timeZone}
                      isAdmin={true}
                    />
                  ) : (
                    <BusinessInsights data={data} isAdmin={true} currency={currency} />
                  )}
                </div>
              </div>
            </div>
          </div>
        ) : (
          /* ================= STAFF OPERATIONAL WORKSPACE ================= */
          <div className="space-y-4">
            <div className="grid grid-cols-1 xl:grid-cols-12 gap-4 items-stretch">
              {canViewSales ? (
                <section
                  aria-label="Personal sales overview"
                  className={`${canViewInventory ? 'xl:col-span-8' : 'xl:col-span-12'} rounded-[8px] border border-border bg-surface overflow-hidden flex flex-col`}
                >
                  <div className="grid grid-cols-1 md:grid-cols-3 divide-y md:divide-y-0 md:divide-x divide-border border-b border-border">
                    <div className="p-4 sm:p-5">
                      <MetricDisplay
                        size="hero"
                        label="My Period Sales"
                        meta={formatCount(op.periodSalesCount, 'bill')}
                        value={formatCurrency(op.periodSalesRevenue, true, currency)}
                        deltaPct={op.salesGrowthPct}
                        deltaLabel={`${formatCount(op.periodUnitsSold, 'unit')} sold`}
                      />
                    </div>
                    <div className="p-4 sm:p-5">
                      <MetricDisplay
                        size="md"
                        label="My Sales (Today)"
                        value={formatCurrency(op.todaySalesRevenue, true, currency)}
                        deltaLabel={`${formatCount(op.todaySalesCount, 'completed order')} today`}
                      />
                    </div>
                    <div className="p-4 sm:p-5">
                      <MetricDisplay
                        size="md"
                        label="Average Order Value"
                        value={formatCurrency(op.averageOrderValue, true, currency)}
                        deltaLabel={`Across ${formatCount(op.periodSalesCount, 'bill')}`}
                      />
                    </div>
                  </div>

                  <div className="flex-1">
                    <RevenueTrendChart
                      embedded
                      data={data?.charts?.salesPurchaseTrend || []}
                      isAdmin={false}
                      currency={currency}
                      granularity={meta.granularity || 'day'}
                      emptyAction={canOperatePos ? { label: 'Open POS', to: '/pos' } : null}
                    />
                  </div>
                </section>
              ) : (
                <section
                  aria-label="Staff workspace summary"
                  className={`${canViewInventory ? 'xl:col-span-8' : 'xl:col-span-12'} rounded-[8px] border border-border bg-surface p-5 flex flex-col justify-between gap-3`}
                >
                  <div className="space-y-1">
                    <h2 className="text-sm font-semibold text-foreground">Assigned Workspace Access</h2>
                    <p className="text-xs text-muted-foreground">
                      Your dashboard displays only the modules enabled by your Company Admin. Sales analytics are hidden because sales permissions are not assigned.
                    </p>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {canBrowseProducts && (
                      <Link to="/products">
                        <Button type="button" variant="outline" size="sm">
                          Browse Products
                        </Button>
                      </Link>
                    )}
                    <Link to="/staff/company">
                      <Button type="button" variant="outline" size="sm">
                        View My Permissions
                      </Button>
                    </Link>
                  </div>
                </section>
              )}

              {canViewInventory && (
                <div className="xl:col-span-4">
                  <InventoryHealthCard
                    operational={op}
                    financial={null}
                    lowStockProducts={data?.lowStockProducts || []}
                    isAdmin={false}
                    currency={currency}
                  />
                </div>
              )}
            </div>

            {canViewSales && (
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-stretch">
                <div className="lg:col-span-7">
                  <RecentTransactionsCard
                    title="My Recent Sales"
                    items={data?.recentSales || []}
                    type="sale"
                    currency={currency}
                    timeZone={timeZone}
                  />
                </div>
                <div className="lg:col-span-5">
                  <ActivityFeedCard
                    activities={data?.recentActivities || []}
                    timeZone={timeZone}
                    isAdmin={false}
                  />
                </div>
              </div>
            )}
          </div>
        )
      ) : null}
    </div>
  );
}

export default DashboardPage;
