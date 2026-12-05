import React, { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import { Download, FileSpreadsheet } from 'lucide-react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
} from 'recharts';
import { DataTable } from '@/components/common/DataTable';
import { Pagination } from '@/components/common/Pagination';
import { ErrorCard } from '@/components/common/ErrorCard';
import { Button } from '@/components/ui/Button';
import { Select } from '@/components/ui/FormControls';
import { DateRangePicker } from '@/components/ui/DateRangePicker';
import { MetricDisplay } from '@/components/ui/MetricDisplay';
import { ChartContainer } from '@/components/ui/ChartContainer';
import { StatusIndicator } from '@/components/ui/StatusBadge';
import { InlineAlert } from '@/components/ui/InlineAlert';
import {
  CHART_AXIS_PROPS,
  CHART_COLORS,
  CHART_GRID_PROPS,
  CHART_TOOLTIP_STYLE,
} from '@/lib/chartTheme';
import { useToast } from '@/context/ToastContext';
import reportService from '@/services/reportService';
import categoryService from '@/services/categoryService';
import supplierService from '@/services/supplierService';
import { formatCurrency, formatDate } from '@/utils/formatters';

const REPORT_NAV = [
  { id: 'sales', label: 'Sales Report', desc: 'Invoice revenue, payment methods, and collections' },
  { id: 'purchases', label: 'Purchase Report', desc: 'Supplier stock receipts and expenditure' },
  { id: 'inventory', label: 'Inventory Valuation', desc: 'Live stock quantities, unit cost, and valuation' },
  { id: 'profit', label: 'Profit & Margin', desc: 'Revenue, COGS, and gross profit by product' },
  { id: 'product', label: 'Product Performance', desc: 'Top-selling SKUs ranked by units and revenue' },
  { id: 'supplier', label: 'Supplier Spend', desc: 'Vendor procurement totals and order counts' },
];

const DATE_PRESET_OPTIONS = [
  { value: 'all_time', label: 'All Time' },
  { value: 'today', label: 'Today' },
  { value: 'last_7_days', label: 'Last 7 Days' },
  { value: 'last_30_days', label: 'Last 30 Days' },
  { value: 'this_month', label: 'This Month' },
  { value: 'custom', label: 'Custom Range' },
];

export function ReportsPage() {
  const { showToast } = useToast();
  const [activeTab, setActiveTab] = useState('sales');
  const [reportData, setReportData] = useState([]);
  const [summaryData, setSummaryData] = useState(null);
  const [categories, setCategories] = useState([]);
  const [suppliers, setSuppliers] = useState([]);

  const [datePreset, setDatePreset] = useState('all_time');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('all');
  const [supplierFilter, setSupplierFilter] = useState('all');

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [exporting, setExporting] = useState(false);
  const [page, setPage] = useState(1);
  const [pagination, setPagination] = useState({ page: 1, limit: 25, totalCount: 0, totalPages: 1 });

  const abortRef = useRef(null);

  const loadDependencies = useCallback(async () => {
    try {
      const [catRes, supRes] = await Promise.all([
        categoryService.getCategoryOptions(),
        supplierService.getSupplierOptions(),
      ]);
      if (catRes.success && catRes.data?.categories) setCategories(catRes.data.categories);
      if (supRes.success && supRes.data?.suppliers) setSuppliers(supRes.data.suppliers);
    } catch {
      // Non-blocking dependency load
    }
  }, []);

  const fetchReport = useCallback(async () => {
    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;
    setLoading(true);
    setError(null);
    try {
      const params = {
        datePreset,
        startDate: datePreset === 'custom' ? startDate : undefined,
        endDate: datePreset === 'custom' ? endDate : undefined,
        category: categoryFilter,
        supplier: supplierFilter,
        page,
        limit: 25,
      };

      let res;
      if (activeTab === 'sales') res = await reportService.getSalesReport(params);
      else if (activeTab === 'purchases') res = await reportService.getPurchaseReport(params);
      else if (activeTab === 'inventory') res = await reportService.getInventoryReport(params);
      else if (activeTab === 'profit') res = await reportService.getProfitReport(params);
      else if (activeTab === 'product') res = await reportService.getProductPerformanceReport(params);
      else if (activeTab === 'supplier') res = await reportService.getSupplierReport(params);

      if (controller.signal.aborted) return;

      if (res?.success && res.data) {
        setReportData(res.data.report || []);
        setSummaryData(res.data.summary || null);
        if (res.data.pagination) {
          setPagination(res.data.pagination);
        } else {
          setPagination({ page: 1, limit: 25, totalCount: (res.data.report || []).length, totalPages: 1 });
        }
      } else {
        throw new Error(res?.message || 'Failed to generate report');
      }
    } catch (err) {
      if (controller.signal.aborted || err?.name === 'CanceledError' || err?.name === 'AbortError') return;
      setError(err?.response?.data?.message || err?.message || 'Error generating report');
    } finally {
      if (abortRef.current === controller) {
        setLoading(false);
      }
    }
  }, [activeTab, datePreset, startDate, endDate, categoryFilter, supplierFilter, page]);

  useEffect(() => {
    loadDependencies();
  }, [loadDependencies]);

  useEffect(() => {
    setPage(1);
  }, [activeTab, datePreset, startDate, endDate, categoryFilter, supplierFilter]);

  useEffect(() => {
    fetchReport();
    return () => abortRef.current?.abort();
  }, [fetchReport]);

  const handleExport = async (format) => {
    setExporting(true);
    try {
      const exportParams = {
        datePreset,
        startDate: datePreset === 'custom' ? startDate : undefined,
        endDate: datePreset === 'custom' ? endDate : undefined,
        category: categoryFilter,
        supplier: supplierFilter,
      };
      const response = await reportService.exportReport(activeTab, format, exportParams);
      const isExcel = format === 'excel';
      const mime = isExcel
        ? 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
        : 'text/csv;charset=utf-8;';
      const ext = isExcel ? 'xlsx' : 'csv';
      const blob = new Blob([response.data], { type: mime });
      const url = window.URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.setAttribute('download', `inventiq_${activeTab}_report_${Date.now()}.${ext}`);
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.URL.revokeObjectURL(url);
      showToast({
        title: 'Export ready',
        message: `${activeTab.toUpperCase()} ${ext.toUpperCase()} downloaded.`,
        variant: 'success',
      });
    } catch {
      showToast({ title: 'Export failed', message: 'Unable to export report.', variant: 'error' });
    } finally {
      setExporting(false);
    }
  };

  const activeMeta = REPORT_NAV.find((r) => r.id === activeTab) || REPORT_NAV[0];

  const summaryMetrics = useMemo(() => {
    if (!summaryData) return [];
    if (activeTab === 'sales') {
      return [
        { label: 'Sales Orders', value: summaryData.totalSalesCount || 0 },
        { label: 'Total Revenue', value: formatCurrency(summaryData.totalRevenue), tone: 'positive' },
        { label: 'Units Sold', value: summaryData.totalItemsSold || 0 },
        { label: 'Average Order Value', value: formatCurrency(summaryData.averageOrderValue) },
      ];
    }
    if (activeTab === 'purchases') {
      return [
        { label: 'Stock Receipts', value: summaryData.totalPurchasesCount || 0 },
        { label: 'Total Expenditure', value: formatCurrency(summaryData.totalExpenditure) },
        { label: 'Units Received', value: summaryData.totalItemsPurchased || 0 },
      ];
    }
    if (activeTab === 'inventory') {
      return [
        { label: 'Catalog SKUs', value: summaryData.totalProductsCount || 0 },
        { label: 'Inventory Cost Value', value: formatCurrency(summaryData.totalInventoryValue), tone: 'positive' },
        { label: 'Low Stock', value: summaryData.lowStockCount || 0, tone: 'warning' },
        { label: 'Out of Stock', value: summaryData.outOfStockCount || 0, tone: 'danger' },
      ];
    }
    if (activeTab === 'profit') {
      const cogsMissing =
        summaryData.totalCostOfGoodsSold === null || summaryData.totalCostOfGoodsSold === undefined;
      const profitMissing =
        summaryData.grossProfit === null || summaryData.grossProfit === undefined;
      return [
        { label: 'Sales Revenue', value: formatCurrency(summaryData.totalRevenue) },
        {
          label: 'COGS',
          value: cogsMissing ? 'Unavailable' : formatCurrency(summaryData.totalCostOfGoodsSold),
          tone: cogsMissing ? 'warning' : 'default',
        },
        {
          label: 'Gross Profit',
          value: profitMissing ? 'Unavailable' : formatCurrency(summaryData.grossProfit),
          tone: profitMissing ? 'warning' : 'positive',
        },
        {
          label: 'Profit Margin',
          value: profitMissing ? 'Unavailable' : `${Number(summaryData.profitMarginPercentage || 0).toFixed(1)}%`,
        },
      ];
    }
    if (activeTab === 'supplier') {
      return [
        { label: 'Suppliers', value: summaryData.totalSuppliersCount || 0 },
        {
          label: 'Total Procurement Spend',
          value: formatCurrency(summaryData.totalExpenditureAcrossSuppliers),
          tone: 'positive',
        },
      ];
    }
    return [];
  }, [activeTab, summaryData]);

  const columns = useMemo(() => {
    if (activeTab === 'sales') {
      return [
        {
          key: 'invoiceNumber',
          label: 'Invoice',
          render: (r) => <span className="font-mono font-semibold text-foreground">{r.invoiceNumber}</span>,
        },
        { key: 'saleDate', label: 'Date', render: (r) => <span className="tabular-nums text-xs text-muted-foreground">{formatDate(r.saleDate)}</span> },
        { key: 'soldBy', label: 'Cashier', render: (r) => r.soldBy?.fullName || 'Staff' },
        { key: 'items', label: 'Items', align: 'right', numeric: true, render: (r) => r.items?.length || 0 },
        { key: 'totalAmount', label: 'Total', align: 'right', numeric: true, render: (r) => <span className="font-semibold">{formatCurrency(r.totalAmount)}</span> },
        { key: 'paymentMethod', label: 'Method', render: (r) => <span className="uppercase text-xs text-muted-foreground">{r.paymentMethod}</span> },
        { key: 'paymentStatus', label: 'Payment', render: (r) => <StatusIndicator status={r.paymentStatus} /> },
      ];
    }
    if (activeTab === 'purchases') {
      return [
        { key: 'invoiceNumber', label: 'Receipt Ref', render: (r) => <span className="font-mono font-semibold text-foreground">{r.invoiceNumber}</span> },
        { key: 'supplier', label: 'Supplier', render: (r) => r.supplier?.supplierName || '—' },
        { key: 'purchaseDate', label: 'Date', render: (r) => <span className="tabular-nums text-xs text-muted-foreground">{formatDate(r.purchaseDate)}</span> },
        { key: 'purchasedBy', label: 'Recorded By', render: (r) => r.purchasedBy?.fullName || '—' },
        { key: 'items', label: 'Items', align: 'right', numeric: true, render: (r) => r.items?.length || 0 },
        { key: 'totalAmount', label: 'Total', align: 'right', numeric: true, render: (r) => <span className="font-semibold">{formatCurrency(r.totalAmount)}</span> },
        { key: 'paymentStatus', label: 'Payment', render: (r) => <StatusIndicator status={r.paymentStatus} /> },
      ];
    }
    if (activeTab === 'inventory') {
      return [
        { key: 'productName', label: 'Product', render: (r) => <span className="font-medium text-foreground">{r.productName}</span> },
        { key: 'sku', label: 'SKU', render: (r) => <span className="font-mono text-xs text-muted-foreground">{r.sku}</span> },
        { key: 'category', label: 'Category', render: (r) => r.category?.categoryName || 'Uncategorized' },
        { key: 'stockQuantity', label: 'Stock', align: 'right', numeric: true, render: (r) => `${r.stockQuantity} ${r.unit || 'pcs'}` },
        { key: 'purchasePrice', label: 'Unit Cost', align: 'right', numeric: true, render: (r) => formatCurrency(r.purchasePrice) },
        { key: 'inventoryValue', label: 'Valuation', align: 'right', numeric: true, render: (r) => <span className="font-semibold">{formatCurrency(r.inventoryValue)}</span> },
        { key: 'stockStatus', label: 'Status', render: (r) => <StatusIndicator status={r.stockStatus || 'in_stock'} /> },
      ];
    }
    if (activeTab === 'profit') {
      return [
        { key: 'productName', label: 'Product', render: (r) => <span className="font-medium text-foreground">{r.productName}</span> },
        { key: 'unitsSold', label: 'Units Sold', align: 'right', numeric: true },
        { key: 'revenue', label: 'Revenue (Pre-Disc.)', align: 'right', numeric: true, render: (r) => formatCurrency(r.revenue) },
        { key: 'cost', label: 'COGS', align: 'right', numeric: true, render: (r) => formatCurrency(r.cost) },
        { key: 'grossProfit', label: 'Profit (Pre-Disc.)', align: 'right', numeric: true, render: (r) => <span className="font-semibold text-[var(--iq-success)]">{formatCurrency(r.grossProfit)}</span> },
        {
          key: 'margin',
          label: 'Margin %',
          align: 'right',
          numeric: true,
          render: (r) => `${(r.revenue > 0 ? (r.grossProfit / r.revenue) * 100 : 0).toFixed(1)}%`,
        },
      ];
    }
    if (activeTab === 'product') {
      return [
        { key: 'productName', label: 'Product', render: (r) => <span className="font-medium text-foreground">{r.productName}</span> },
        { key: 'sku', label: 'SKU', render: (r) => <span className="font-mono text-xs text-muted-foreground">{r.sku}</span> },
        { key: 'unitsSold', label: 'Units Sold', align: 'right', numeric: true },
        { key: 'revenue', label: 'Revenue (Pre-Disc.)', align: 'right', numeric: true, render: (r) => formatCurrency(r.revenue) },
        { key: 'profit', label: 'Profit (Pre-Disc.)', align: 'right', numeric: true, render: (r) => <span className="font-semibold text-[var(--iq-success)]">{formatCurrency(r.profit)}</span> },
        { key: 'remainingStock', label: 'Remaining', align: 'right', numeric: true },
      ];
    }
    return [
      { key: 'supplierName', label: 'Supplier', render: (r) => <span className="font-medium text-foreground">{r.supplierName}</span> },
      { key: 'contactPerson', label: 'Contact', render: (r) => r.contactPerson || '—' },
      { key: 'phone', label: 'Phone / Email', render: (r) => <span className="text-xs text-muted-foreground">{[r.phone, r.email].filter(Boolean).join(' · ') || '—'}</span> },
      { key: 'productsSuppliedCount', label: 'Products', align: 'right', numeric: true },
      { key: 'purchaseCount', label: 'Receipts', align: 'right', numeric: true },
      { key: 'totalPurchasesAmount', label: 'Total Spend', align: 'right', numeric: true, render: (r) => <span className="font-semibold">{formatCurrency(r.totalPurchasesAmount)}</span> },
    ];
  }, [activeTab]);

  const chartSeries = useMemo(() => {
    if (activeTab === 'product' || activeTab === 'profit') {
      return reportData.slice(0, 8).map((r) => ({
        name: (r.productName || '').slice(0, 18),
        value: Number(activeTab === 'profit' ? r.grossProfit || 0 : r.revenue || 0),
      }));
    }
    if (activeTab === 'supplier') {
      return reportData.slice(0, 8).map((r) => ({
        name: (r.supplierName || '').slice(0, 18),
        value: Number(r.totalPurchasesAmount || 0),
      }));
    }
    return [];
  }, [activeTab, reportData]);

  const showDateFilter = activeTab !== 'inventory' && activeTab !== 'supplier';

  return (
    <div className="space-y-4 max-w-[1440px] mx-auto">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-foreground">Reports</h1>
          <p className="text-xs text-muted-foreground mt-0.5">{activeMeta.desc}</p>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={exporting}
            onClick={() => handleExport('csv')}
          >
            <Download className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Export CSV</span>
          </Button>
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={exporting}
            onClick={() => handleExport('excel')}
          >
            <FileSpreadsheet className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Export Excel</span>
          </Button>
        </div>
      </div>

      {/* Report Navigation + Workspace Split */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        <nav aria-label="Report categories" className="lg:col-span-3 rounded-[8px] border border-border bg-surface p-2 space-y-0.5">
          {REPORT_NAV.map((item) => {
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveTab(item.id)}
                className={`w-full text-left px-3 py-2 rounded-[5px] text-xs transition-colors cursor-pointer ${
                  active
                    ? 'bg-accent text-accent-foreground font-semibold'
                    : 'text-muted-foreground hover:text-foreground hover:bg-surface-hover font-medium'
                }`}
              >
                {item.label}
              </button>
            );
          })}
        </nav>

        <div className="lg:col-span-9 space-y-4">
          {/* Contextual Filter Bar */}
          <div className="rounded-[8px] border border-border bg-surface p-3.5 flex flex-wrap items-end gap-3">
            {showDateFilter && (
              <div className="w-44">
                <Select
                  label="Period"
                  value={datePreset}
                  onChange={(e) => setDatePreset(e.target.value)}
                  options={DATE_PRESET_OPTIONS}
                />
              </div>
            )}
            {showDateFilter && datePreset === 'custom' && (
              <DateRangePicker
                startDate={startDate}
                endDate={endDate}
                onStartDateChange={setStartDate}
                onEndDateChange={setEndDate}
              />
            )}
            {activeTab === 'inventory' && (
              <div className="w-48">
                <Select
                  label="Category"
                  value={categoryFilter}
                  onChange={(e) => setCategoryFilter(e.target.value)}
                  options={[
                    { value: 'all', label: 'All Categories' },
                    ...categories.map((c) => ({ value: c._id, label: c.categoryName })),
                  ]}
                />
              </div>
            )}
            {(activeTab === 'purchases' || activeTab === 'inventory') && (
              <div className="w-48">
                <Select
                  label="Supplier"
                  value={supplierFilter}
                  onChange={(e) => setSupplierFilter(e.target.value)}
                  options={[
                    { value: 'all', label: 'All Suppliers' },
                    ...suppliers.map((s) => ({ value: s._id, label: s.supplierName })),
                  ]}
                />
              </div>
            )}
            {!showDateFilter && activeTab === 'supplier' && (
              <p className="text-xs text-muted-foreground">Showing lifetime procurement totals across all registered suppliers.</p>
            )}
          </div>

          {error && <ErrorCard title="Failed to load report" message={error} onRetry={fetchReport} />}

          {activeTab === 'profit' &&
            summaryData &&
            (summaryData.grossProfit === null || summaryData.grossProfit === undefined) && (
              <InlineAlert variant="warning" title="Incomplete historical cost snapshots">
                <p>
                  COGS and Gross Profit are marked Unavailable because one or more historical sales in this period lack verified unit cost snapshots.
                </p>
              </InlineAlert>
            )}

          {summaryMetrics.length > 0 && (
            <div className="rounded-[8px] border border-border bg-surface grid grid-cols-2 sm:grid-cols-4 divide-y sm:divide-y-0 sm:divide-x divide-border">
              {summaryMetrics.map((m) => (
                <div key={m.label} className="p-4">
                  <MetricDisplay size="md" label={m.label} value={m.value} tone={m.tone} />
                </div>
              ))}
            </div>
          )}

          {chartSeries.length > 0 && !loading && (
            <ChartContainer
              title={
                activeTab === 'profit'
                  ? 'Top Products by Gross Profit'
                  : activeTab === 'product'
                  ? 'Top Products by Revenue'
                  : 'Top Suppliers by Spend'
              }
            >
              <ResponsiveContainer width="100%" height={200}>
                <BarChart data={chartSeries} margin={{ top: 6, right: 8, left: 0, bottom: 0 }}>
                  <CartesianGrid {...CHART_GRID_PROPS} />
                  <XAxis dataKey="name" {...CHART_AXIS_PROPS} />
                  <YAxis {...CHART_AXIS_PROPS} width={56} tickFormatter={(v) => formatCurrency(v, false)} />
                  <Tooltip contentStyle={CHART_TOOLTIP_STYLE} formatter={(v) => formatCurrency(v)} />
                  <Bar isAnimationActive={false} dataKey="value" fill={CHART_COLORS.primary} radius={[3, 3, 0, 0]} maxBarSize={28} />
                </BarChart>
              </ResponsiveContainer>
            </ChartContainer>
          )}

          <DataTable
            ariaLabel={`${activeMeta.label} table`}
            columns={columns}
            data={reportData}
            getRowId={(row, idx) => row._id || `${activeTab}-${idx}`}
            loading={loading}
            emptyTitle="No report records"
            emptyDescription="Adjust your date range or filters to generate report rows."
          />

          {pagination.totalPages > 1 && (
            <Pagination
              page={pagination.page}
              totalPages={pagination.totalPages}
              totalCount={pagination.totalCount}
              limit={pagination.limit}
              onPageChange={setPage}
            />
          )}
        </div>
      </div>
    </div>
  );
}

export default ReportsPage;
