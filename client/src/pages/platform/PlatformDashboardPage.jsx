import React, { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Building2,
  Users,
  UserCheck,
  KeyRound,
  AlertTriangle,
  Activity,
  RefreshCw,
  ArrowRight,
  Clock,
} from 'lucide-react';
import platformService from '@/services/platformService';
import {
  PlatformMetricCard,
  PlatformStatusBadge,
  formatPlatformActionLabel,
} from '@/components/platform/PlatformComponents';
import { Button } from '@/components/ui/Button';

const RANGES = [
  { value: '7d', label: 'Last 7 days' },
  { value: '30d', label: 'Last 30 days' },
  { value: '90d', label: 'Last 90 days' },
  { value: 'all', label: 'All time' },
];

function formatDate(val) {
  if (!val) return '—';
  return new Date(val).toLocaleDateString(undefined, {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  });
}

function formatDateTime(val) {
  if (!val) return '—';
  return new Date(val).toLocaleString(undefined, {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function PlatformDashboardPage() {
  const [range, setRange] = useState('30d');
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const loadDashboard = useCallback(async (selectedRange) => {
    setLoading(true);
    setError('');
    try {
      const res = await platformService.getDashboard(selectedRange);
      setData(res?.data || res);
    } catch (err) {
      setError(err?.response?.data?.message || err?.message || 'Unable to load platform overview.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadDashboard(range);
  }, [range, loadDashboard]);

  const kpis = data?.kpis || {};
  const charts = data?.charts || {};
  const trend = charts.registrationTrend || [];
  const maxTrend = Math.max(1, ...trend.map((t) => Math.max(t.companies || 0, t.users || 0)));
  const accountDist = charts.accountDistribution || [];
  const accountTotal = Math.max(1, accountDist.reduce((acc, item) => acc + (item.value || 0), 0));
  const companyDist = charts.companyStatusDistribution || [];
  const companyTotal = Math.max(1, companyDist.reduce((acc, item) => acc + (item.value || 0), 0));

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-foreground">
            Platform Overview
          </h1>
          <p className="text-sm text-muted-foreground mt-1">
            Monitor registered companies, platform adoption, account activity, and system health.
          </p>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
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
            onClick={() => loadDashboard(range)}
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
          className="rounded-[8px] border border-red-200 dark:border-red-900 bg-red-50 dark:bg-red-950/30 p-4 flex items-center justify-between gap-3"
        >
          <div className="text-sm text-red-700 dark:text-red-300">{error}</div>
          <Button type="button" variant="outline" size="sm" onClick={() => loadDashboard(range)}>
            Retry
          </Button>
        </div>
      )}

      {loading && !data ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {[1, 2, 3, 4].map((idx) => (
            <div
              key={idx}
              className="h-28 rounded-[8px] border border-border bg-surface animate-pulse p-4"
            />
          ))}
        </div>
      ) : (
        <>
          {/* Grouped KPI Cards */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <PlatformMetricCard
              title="Registered Companies"
              value={kpis.totalCompanies ?? 0}
              subtitle={`${kpis.activeCompanies ?? 0} active · ${kpis.suspendedCompanies ?? 0} suspended`}
              icon={Building2}
            />
            <PlatformMetricCard
              title="Platform Users"
              value={kpis.totalUsers ?? 0}
              subtitle={`${kpis.companyAdmins ?? 0} Company Admins · ${kpis.staffAccounts ?? 0} Staff`}
              icon={Users}
            />
            <PlatformMetricCard
              title="Staff Connectivity"
              value={kpis.connectedStaff ?? 0}
              subtitle={`${kpis.unconnectedStaff ?? 0} unconnected · ${kpis.pendingConnectionRequests ?? 0} pending requests`}
              icon={UserCheck}
            />
            <PlatformMetricCard
              title="Active Sessions"
              value={kpis.activeSessions ?? 0}
              subtitle={`${kpis.verifiedUsers ?? 0} verified accounts · ${kpis.suspendedUsers ?? 0} suspended`}
              icon={KeyRound}
            />
          </div>

          {/* Attention Required & System Health */}
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
            <section className="lg:col-span-2 rounded-[8px] border border-border bg-surface p-4 space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="text-sm font-semibold text-foreground flex items-center gap-2">
                  <AlertTriangle className="h-4 w-4 text-amber-500" aria-hidden="true" />
                  Attention Required
                </h2>
                <Link to="/platform/security" className="text-xs text-primary hover:underline">
                  Security Events
                </Link>
              </div>
              {data?.attentionItems?.length ? (
                <div className="space-y-2">
                  {data.attentionItems.map((item) => (
                    <Link
                      key={item.id}
                      to={item.link}
                      className="flex items-center justify-between gap-3 p-3 rounded-[6px] border border-border bg-background hover:bg-muted/30 transition-colors"
                    >
                      <div className="min-w-0">
                        <div className="text-sm font-medium text-foreground">{item.title}</div>
                        <div className="text-xs text-muted-foreground">{item.description}</div>
                      </div>
                      <ArrowRight className="h-4 w-4 text-muted-foreground shrink-0" />
                    </Link>
                  ))}
                </div>
              ) : (
                <p className="text-sm text-muted-foreground py-3">
                  No critical platform alerts or pending escalations require action.
                </p>
              )}
            </section>

            <section className="rounded-[8px] border border-border bg-surface p-4 space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="text-sm font-semibold text-foreground flex items-center gap-2">
                  <Activity className="h-4 w-4 text-primary" aria-hidden="true" />
                  System Health
                </h2>
                <Link to="/platform/system-health" className="text-xs text-primary hover:underline">
                  Details
                </Link>
              </div>
              <div className="space-y-2 text-xs">
                <div className="flex items-center justify-between py-1 border-b border-border">
                  <span className="text-muted-foreground">API Service</span>
                  <PlatformStatusBadge status={data?.systemHealth?.apiStatus || 'healthy'} />
                </div>
                <div className="flex items-center justify-between py-1 border-b border-border">
                  <span className="text-muted-foreground">MongoDB</span>
                  <PlatformStatusBadge
                    status={data?.systemHealth?.database?.status || 'healthy'}
                  />
                </div>
                <div className="flex items-center justify-between py-1 border-b border-border">
                  <span className="text-muted-foreground">DB Latency</span>
                  <span className="font-mono text-foreground">
                    {data?.systemHealth?.database?.latencyMs != null
                      ? `${data.systemHealth.database.latencyMs} ms`
                      : '—'}
                  </span>
                </div>
                <div className="flex items-center justify-between py-1">
                  <span className="text-muted-foreground">Email Provider</span>
                  <PlatformStatusBadge
                    status={data?.systemHealth?.emailProvider?.status || 'unconfigured'}
                  />
                </div>
              </div>
            </section>
          </div>

          {/* Platform Growth & Distributions */}
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
            <section className="lg:col-span-2 rounded-[8px] border border-border bg-surface p-4 space-y-4">
              <div className="flex items-center justify-between">
                <div>
                  <h2 className="text-sm font-semibold text-foreground">
                    Registrations Over Time
                  </h2>
                  <p className="text-xs text-muted-foreground">
                    Daily new companies and user accounts from database records
                  </p>
                </div>
                <Link to="/platform/analytics" className="text-xs text-primary hover:underline">
                  Full Analytics
                </Link>
              </div>

              {trend.length === 0 ? (
                <div className="h-40 flex items-center justify-center text-sm text-muted-foreground border border-dashed border-border rounded-[6px]">
                  No registrations recorded in the selected date range.
                </div>
              ) : (
                <div className="space-y-2">
                  <div className="flex items-end gap-1.5 h-40 pt-4 overflow-x-auto pb-2">
                    {trend.slice(-20).map((point) => (
                      <div
                        key={point.date}
                        className="flex-1 min-w-[20px] flex flex-col items-center gap-1"
                        title={`${point.date}: ${point.companies} companies, ${point.users} users`}
                      >
                        <div className="w-full flex items-end justify-center gap-0.5 h-28">
                          <div
                            className="w-2.5 rounded-t bg-primary"
                            style={{
                              height: `${Math.max(4, Math.round(((point.companies || 0) / maxTrend) * 100))}%`,
                            }}
                          />
                          <div
                            className="w-2.5 rounded-t bg-emerald-500/80"
                            style={{
                              height: `${Math.max(4, Math.round(((point.users || 0) / maxTrend) * 100))}%`,
                            }}
                          />
                        </div>
                        <span className="text-[10px] text-muted-foreground font-mono">
                          {point.date.slice(5)}
                        </span>
                      </div>
                    ))}
                  </div>
                  <div className="flex items-center gap-4 text-xs text-muted-foreground">
                    <span className="inline-flex items-center gap-1.5">
                      <span className="h-2.5 w-2.5 rounded-sm bg-primary" /> Companies
                    </span>
                    <span className="inline-flex items-center gap-1.5">
                      <span className="h-2.5 w-2.5 rounded-sm bg-emerald-500/80" /> Users
                    </span>
                  </div>
                </div>
              )}
            </section>

            <section className="rounded-[8px] border border-border bg-surface p-4 space-y-4">
              <h2 className="text-sm font-semibold text-foreground">Account & Company Mix</h2>
              <div className="space-y-3">
                <div className="text-xs font-medium text-muted-foreground">Account Types</div>
                {accountDist.map((item) => (
                  <div key={item.name} className="space-y-1">
                    <div className="flex justify-between text-xs">
                      <span className="text-foreground">{item.name}</span>
                      <span className="font-mono text-muted-foreground">{item.value}</span>
                    </div>
                    <div className="h-1.5 rounded-full bg-muted overflow-hidden">
                      <div
                        className="h-full bg-primary rounded-full"
                        style={{ width: `${Math.round(((item.value || 0) / accountTotal) * 100)}%` }}
                      />
                    </div>
                  </div>
                ))}
              </div>
              <div className="space-y-3 pt-2 border-t border-border">
                <div className="text-xs font-medium text-muted-foreground">Company Status</div>
                {companyDist.map((item) => (
                  <div key={item.name} className="space-y-1">
                    <div className="flex justify-between text-xs">
                      <span className="text-foreground">{item.name}</span>
                      <span className="font-mono text-muted-foreground">{item.value}</span>
                    </div>
                    <div className="h-1.5 rounded-full bg-muted overflow-hidden">
                      <div
                        className="h-full bg-emerald-500 rounded-full"
                        style={{ width: `${Math.round(((item.value || 0) / companyTotal) * 100)}%` }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            </section>
          </div>

          {/* Recent Companies & Recent Audit Activity */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <section className="rounded-[8px] border border-border bg-surface overflow-hidden">
              <div className="px-4 py-3 border-b border-border flex items-center justify-between">
                <h2 className="text-sm font-semibold text-foreground">Recent Companies</h2>
                <Link to="/platform/companies" className="text-xs text-primary hover:underline">
                  View all
                </Link>
              </div>
              {data?.recentCompanies?.length ? (
                <div className="overflow-x-auto">
                  <table className="w-full text-sm">
                    <thead className="bg-muted/40 text-xs text-muted-foreground">
                      <tr>
                        <th className="text-left px-4 py-2.5 font-medium">Company</th>
                        <th className="text-left px-4 py-2.5 font-medium">Owner</th>
                        <th className="text-left px-4 py-2.5 font-medium">Members</th>
                        <th className="text-left px-4 py-2.5 font-medium">Status</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-border">
                      {data.recentCompanies.map((c) => (
                        <tr key={c.id} className="hover:bg-muted/20">
                          <td className="px-4 py-2.5">
                            <Link
                              to={`/platform/companies/${c.id}`}
                              className="font-medium text-foreground hover:text-primary"
                            >
                              {c.companyName}
                            </Link>
                            <div className="text-[11px] text-muted-foreground font-mono">
                              {c.publicCompanyId}
                            </div>
                          </td>
                          <td className="px-4 py-2.5 text-xs text-muted-foreground">
                            {c.ownerName || '—'}
                          </td>
                          <td className="px-4 py-2.5 text-xs font-mono text-foreground">
                            {c.membershipCount ?? 0}
                          </td>
                          <td className="px-4 py-2.5">
                            <PlatformStatusBadge status={c.status} />
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ) : (
                <div className="p-6 text-center text-sm text-muted-foreground">
                  No companies registered yet.
                </div>
              )}
            </section>

            <section className="rounded-[8px] border border-border bg-surface overflow-hidden">
              <div className="px-4 py-3 border-b border-border flex items-center justify-between">
                <h2 className="text-sm font-semibold text-foreground">Recent Platform Activity</h2>
                <Link to="/platform/audit-logs" className="text-xs text-primary hover:underline">
                  Audit Logs
                </Link>
              </div>
              {data?.recentActivity?.length ? (
                <ul className="divide-y divide-border">
                  {data.recentActivity.map((log) => (
                    <li key={log.id} className="px-4 py-2.5 flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <div className="text-xs font-medium text-foreground truncate">
                          {formatPlatformActionLabel(log.action)}
                        </div>
                        <div className="text-[11px] text-muted-foreground truncate">
                          {log.actorName || 'Platform'} · {log.targetType}
                          {log.companyName ? ` (${log.companyName})` : ''}
                        </div>
                      </div>
                      <span className="text-[11px] text-muted-foreground shrink-0 inline-flex items-center gap-1">
                        <Clock className="h-3 w-3" aria-hidden="true" />
                        {formatDateTime(log.createdAt)}
                      </span>
                    </li>
                  ))}
                </ul>
              ) : (
                <div className="p-6 text-center text-sm text-muted-foreground">
                  No platform audit events recorded yet.
                </div>
              )}
            </section>
          </div>
        </>
      )}
    </div>
  );
}
