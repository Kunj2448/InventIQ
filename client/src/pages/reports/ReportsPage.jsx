import React, { useState, useEffect, useCallback } from 'react';
import {
  FileText,
  CreditCard,
  ShoppingCart,
  Package,
  TrendingUp,
  Truck,
  Download,
  FileSpreadsheet,
  CheckCircle2,
  AlertCircle,
} from 'lucide-react';
import { PageHeader } from '@/components/common/PageHeader';
import { PageContainer } from '@/components/common/PageContainer';
import { SkeletonTable } from '@/components/ui/Skeleton';
import { ErrorCard } from '@/components/common/ErrorCard';
import { ReportFilters } from '@/components/reports/ReportFilters';
import { ReportSummaryCards } from '@/components/reports/ReportSummaryCards';
import { ReportTable } from '@/components/reports/ReportTable';
import { Button } from '@/components/ui/Button';

import reportService from '@/services/reportService';
import categoryService from '@/services/categoryService';
import supplierService from '@/services/supplierService';

export function ReportsPage() {
  // Active Tab Report Type: 'sales' | 'purchases' | 'inventory' | 'profit' | 'product' | 'supplier'
  const [activeTab, setActiveTab] = useState('sales');

  // Report Data & Summary States
  const [reportData, setReportData] = useState([]);
  const [summaryData, setSummaryData] = useState(null);

  // Dependency Option States
  const [categories, setCategories] = useState([]);
  const [suppliers, setSuppliers] = useState([]);

  // Filter States
  const [datePreset, setDatePreset] = useState('all_time');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('all');
  const [supplierFilter, setSupplierFilter] = useState('all');

  // Loading & Error States
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  // Toast Notification State
  const [toast, setToast] = useState(null);

  const showToast = (type, message) => {
    setToast({ type, message });
    setTimeout(() => setToast(null), 4000);
  };

  // Load Dependencies (Categories & Suppliers) for Filter Bar
  const loadDependencies = useCallback(async () => {
    try {
      const [catRes, supRes] = await Promise.all([
        categoryService.getCategories({ limit: 100 }),
        supplierService.getSuppliers({ limit: 100 }),
      ]);
      if (catRes.success && catRes.data?.categories) setCategories(catRes.data.categories);
      if (supRes.success && supRes.data?.suppliers) setSuppliers(supRes.data.suppliers);
    } catch (err) {
      console.error('Failed to load report filter options:', err);
    }
  }, []);

  // Fetch Report Data based on active tab and filters
  const fetchReport = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const params = {
        datePreset,
        startDate: datePreset === 'custom' ? startDate : undefined,
        endDate: datePreset === 'custom' ? endDate : undefined,
        category: categoryFilter,
        supplier: supplierFilter,
      };

      let res;
      if (activeTab === 'sales') {
        res = await reportService.getSalesReport(params);
      } else if (activeTab === 'purchases') {
        res = await reportService.getPurchaseReport(params);
      } else if (activeTab === 'inventory') {
        res = await reportService.getInventoryReport(params);
      } else if (activeTab === 'profit') {
        res = await reportService.getProfitReport(params);
      } else if (activeTab === 'product') {
        res = await reportService.getProductPerformanceReport(params);
      } else if (activeTab === 'supplier') {
        res = await reportService.getSupplierReport(params);
      }

      if (res && res.success && res.data) {
        setReportData(res.data.report || []);
        setSummaryData(res.data.summary || null);
      } else {
        throw new Error(res?.message || 'Failed to generate report');
      }
    } catch (err) {
      const msg = err.response?.data?.message || err.message || 'Error generating report';
      setError(msg);
    } finally {
      setLoading(false);
    }
  }, [activeTab, datePreset, startDate, endDate, categoryFilter, supplierFilter]);

  useEffect(() => {
    loadDependencies();
  }, [loadDependencies]);

  useEffect(() => {
    fetchReport();
  }, [fetchReport]);

  // Export CSV Handler
  const handleExportCSV = async () => {
    try {
      showToast('success', `Generating ${activeTab.toUpperCase()} CSV Export...`);
      const response = await reportService.exportReport(activeTab, 'csv');

      const blob = new Blob([response.data], { type: 'text/csv;charset=utf-8;' });
      const url = window.URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.setAttribute('download', `inventiq_${activeTab}_report_${Date.now()}.csv`);
      document.body.appendChild(link);
      link.click();
      link.remove();
    } catch {
      showToast('error', 'Failed to export CSV report.');
    }
  };

  // Export Excel Handler
  const handleExportExcel = async () => {
    try {
      showToast('success', `Generating ${activeTab.toUpperCase()} Excel Export...`);
      const response = await reportService.exportReport(activeTab, 'excel');

      const blob = new Blob([response.data], { type: 'application/vnd.ms-excel' });
      const url = window.URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.setAttribute('download', `inventiq_${activeTab}_report_${Date.now()}.csv`);
      document.body.appendChild(link);
      link.click();
      link.remove();
    } catch {
      showToast('error', 'Failed to export Excel report.');
    }
  };

  return (
    <PageContainer>
      {/* Toast Notification Banner */}
      {toast && (
        <div
          className={`p-3.5 rounded-lg border flex items-center justify-between transition-all text-xs font-semibold shadow-xs ${
            toast.type === 'success'
              ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
              : 'bg-rose-50 text-rose-800 border-rose-200'
          }`}
        >
          <div className="flex items-center space-x-2">
            {toast.type === 'success' ? (
              <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0" />
            ) : (
              <AlertCircle className="h-4 w-4 text-rose-600 shrink-0" />
            )}
            <span>{toast.message}</span>
          </div>
          <button onClick={() => setToast(null)} className="text-slate-400 hover:text-slate-600 ml-4 cursor-pointer">
            ✕
          </button>
        </div>
      )}

      {/* Page Header */}
      <PageHeader
        title="Reports & Business Analytics"
        description="Generate audit reports, calculate gross profit margins, evaluate product velocity, and export CSV/Excel files."
        action={
          <div className="flex items-center space-x-2">
            <Button variant="secondary" onClick={handleExportCSV}>
              <Download className="h-4 w-4 text-emerald-600" />
              <span>Export CSV</span>
            </Button>
            <Button variant="primary" onClick={handleExportExcel}>
              <FileSpreadsheet className="h-4 w-4" />
              <span>Export Excel</span>
            </Button>
          </div>
        }
      />

      {/* Report Module Tabs */}
      <div className="flex border-b border-slate-200 mb-5 overflow-x-auto text-xs font-semibold text-slate-600 space-x-2 bg-white px-3 pt-1 rounded-xl shadow-xs border">
        {[
          { id: 'sales', label: 'Sales Audit', icon: CreditCard },
          { id: 'purchases', label: 'Purchase Orders', icon: ShoppingCart },
          { id: 'inventory', label: 'Inventory Valuation', icon: Package },
          { id: 'profit', label: 'Profit & Loss', icon: TrendingUp },
          { id: 'product', label: 'Product Velocity', icon: FileText },
          { id: 'supplier', label: 'Supplier Audit', icon: Truck },
        ].map((tab) => {
          const Icon = tab.icon;
          const isActive = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              onClick={() => {
                setActiveTab(tab.id);
                setCategoryFilter('all');
                setSupplierFilter('all');
              }}
              className={`py-2.5 px-3 border-b-2 transition-all flex items-center space-x-1.5 whitespace-nowrap cursor-pointer ${
                isActive
                  ? 'border-blue-600 text-blue-600 font-bold'
                  : 'border-transparent text-slate-500 hover:text-slate-900'
              }`}
            >
              <Icon className="h-3.5 w-3.5 shrink-0" />
              <span>{tab.label}</span>
            </button>
          );
        })}
      </div>

      {/* Report Filters Bar */}
      <ReportFilters
        datePreset={datePreset}
        onDatePresetChange={(val) => setDatePreset(val)}
        startDate={startDate}
        onStartDateChange={(val) => setStartDate(val)}
        endDate={endDate}
        onEndDateChange={(val) => setEndDate(val)}
        category={categoryFilter}
        onCategoryChange={(val) => setCategoryFilter(val)}
        supplier={supplierFilter}
        onSupplierChange={(val) => setSupplierFilter(val)}
        categories={categories}
        suppliers={suppliers}
        onExportCSV={handleExportCSV}
        onExportExcel={handleExportExcel}
        activeReportType={activeTab}
      />

      {/* Main Content Area */}
      {loading ? (
        <SkeletonTable rows={5} columns={6} />
      ) : error ? (
        <ErrorCard title="Unable to generate report" message={error} onRetry={fetchReport} />
      ) : (
        <>
          {/* Dynamic Summary Cards */}
          <ReportSummaryCards activeReportType={activeTab} summary={summaryData} />

          {/* Report Data Table */}
          <ReportTable activeReportType={activeTab} data={reportData} />
        </>
      )}
    </PageContainer>
  );
}
