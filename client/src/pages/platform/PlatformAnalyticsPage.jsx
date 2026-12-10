import React, { useCallback, useEffect, useState } from 'react';
import { BarChart3, RefreshCw } from 'lucide-react';
import platformService from '@/services/platformService';
import { PlatformMetricCard } from '@/components/platform/PlatformComponents';
import { Button } from '@/components/ui/Button';

const RANGES = [
  { value: '7d', label: '7 Days' },
  { value: '30d', label: '30 Days' },
  { value: '90d', label: '90 Days' },
  { value: 'all', label: 'All Time' },
];

export function PlatformAnalyticsPage() {
  const [range, setRange] = useState('30d');
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const loadAnalytics = useCallback(async (selectedRange) => {
    setLoading(true);
    setError('');
    try {
      const res = await platformService.getAnalytics(selectedRange);
      setData(res?.data || res);
    } catch (err) {
      setError(err?.response?.data?.message || err?.message || 'Failed to load analytics.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadAnalytics(range);
  }, [range, loadAnalytics]);

  const summary = data?.summary || {};
  const charts = data?.charts || {};
  const reqTotal = Math.max(
    1,
    (charts.connectionRequests || []).reduce((acc, r) => acc + (r.count || 0), 0)
  );
  const statusTotal = Math.max(
    1,
    (charts.companyStatuses || []).reduce((acc, s) => acc + (s.count || 0), 0)
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-foreground">
            Platform Analytics
          </h1>
          <p className="text-sm text-muted-foreground mt-1">
            Database-backed SaaS adoption, verification, and connection request metrics.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <div className="inline-flex rounded-[6px] border border-border bg-surface p-0.5">
            {RANGES.map((r) => (
              <button
                key={r.value}
                type="button"
                onClick={() => setRange(r.value)}
                className={`px-2.5 py-1.5 rounded-[4px] text-xs font-medium transition-colors ${
                  range === r.value
                    ? 'bg-primary text-primary-foreground'
                    : 'text-muted-foreground hover:text-foreground'
                }`}
              >
                {r.label}
              </button>
            ))}
          </div>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => loadAnalytics(range)}
            disabled={loading}
          >
            <RefreshCw className={`h-3.5 w-3.5 mr-1.5 ${loading ? 'animate-spin' : ''}`} />
            Refresh
          </Button>
        </div>
      </div>

      {error && (
        <div
          role="alert"
          className="rounded-[8px] border border-red-200 dark:border-red-900 bg-red-50 dark:bg-red-950/30 p-4 flex items-center justify-between"
        >
          <span className="text-sm text-red-700 dark:text-red-300">{error}</span>
          <Button type="button" variant="outline" size="sm" onClick={() => loadAnalytics(range)}>
            Retry
          </Button>
        </div>
      )}

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <PlatformMetricCard
          title="Email Verification Rate"
          value={`${summary.verificationRatePct ?? 0}%`}
          subtitle="Verified users out of total accounts"
          icon={BarChart3}
        />
        <PlatformMetricCard
          title="Staff Connection Adoption"
          value={`${summary.staffConnectionAdoptionPct ?? 0}%`}
          subtitle="Staff with an active company membership"
          icon={BarChart3}
        />
        <PlatformMetricCard
          title="Avg Active Memberships"
          value={summary.avgActiveMembershipsPerCompany ?? 0}
          subtitle="Active memberships per active company"
          icon={BarChart3}
        />
        <PlatformMetricCard
          title="Request Approval Rate"
          value={`${summary.requestApprovalRatePct ?? 0}%`}
          subtitle="Approved out of reviewed requests"
          icon={BarChart3}
        />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <section className="rounded-[8px] border border-border bg-surface p-4 space-y-3">
          <h2 className="text-sm font-semibold text-foreground">Connection Request Outcomes</h2>
          {(charts.connectionRequests || []).map((row) => (
            <div key={row.status} className="space-y-1">
              <div className="flex justify-between text-xs">
                <span className="text-foreground">{row.status}</span>
                <span className="font-mono text-muted-foreground">{row.count}</span>
              </div>
              <div className="h-2 rounded-full bg-muted overflow-hidden">
                <div
                  className="h-full bg-primary rounded-full"
                  style={{ width: `${Math.round(((row.count || 0) / reqTotal) * 100)}%` }}
                />
              </div>
            </div>
          ))}
        </section>

        <section className="rounded-[8px] border border-border bg-surface p-4 space-y-3">
          <h2 className="text-sm font-semibold text-foreground">Company Status Distribution</h2>
          {(charts.companyStatuses || []).length === 0 ? (
            <div className="py-6 text-center text-xs text-muted-foreground">
              No company status data available.
            </div>
          ) : (
            (charts.companyStatuses || []).map((row) => (
              <div key={row.status} className="space-y-1">
                <div className="flex justify-between text-xs">
                  <span className="text-foreground capitalize">{row.status}</span>
                  <span className="font-mono text-muted-foreground">{row.count}</span>
                </div>
                <div className="h-2 rounded-full bg-muted overflow-hidden">
                  <div
                    className="h-full bg-emerald-500 rounded-full"
                    style={{ width: `${Math.round(((row.count || 0) / statusTotal) * 100)}%` }}
                  />
                </div>
              </div>
            ))
          )}
        </section>
      </div>
    </div>
  );
}
