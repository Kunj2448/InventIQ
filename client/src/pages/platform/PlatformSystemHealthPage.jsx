import React, { useCallback, useEffect, useState } from 'react';
import { Activity, Database, Mail, Server, RefreshCw } from 'lucide-react';
import platformService from '@/services/platformService';
import { PlatformStatusBadge } from '@/components/platform/PlatformComponents';
import { Button } from '@/components/ui/Button';

export function PlatformSystemHealthPage() {
  const [health, setHealth] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const loadHealth = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await platformService.getSystemHealth();
      setHealth(res?.data || res);
    } catch (err) {
      setError(err?.response?.data?.message || err?.message || 'Failed to load system health.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadHealth();
  }, [loadHealth]);

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-foreground">System Health</h1>
          <p className="text-sm text-muted-foreground mt-1">
            Live database connectivity, API runtime status, and sanitized provider diagnostics.
          </p>
        </div>
        <Button type="button" variant="outline" size="sm" onClick={loadHealth} disabled={loading}>
          <RefreshCw className={`h-3.5 w-3.5 mr-1.5 ${loading ? 'animate-spin' : ''}`} />
          Run Check
        </Button>
      </div>

      {error && (
        <div
          role="alert"
          className="rounded-[8px] border border-red-200 dark:border-red-900 bg-red-50 dark:bg-red-950/30 p-4 flex items-center justify-between"
        >
          <span className="text-sm text-red-700 dark:text-red-300">{error}</span>
          <Button type="button" variant="outline" size="sm" onClick={loadHealth}>
            Retry
          </Button>
        </div>
      )}

      {health && (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <section className="rounded-[8px] border border-border bg-surface p-4 space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-sm font-semibold text-foreground flex items-center gap-2">
                <Server className="h-4 w-4 text-primary" /> API Runtime
              </span>
              <PlatformStatusBadge status={health.apiStatus} />
            </div>
            <dl className="space-y-1.5 text-xs">
              <div className="flex justify-between">
                <dt className="text-muted-foreground">Application Version</dt>
                <dd className="font-mono text-foreground">{health.application?.version || '3.0.0'}</dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-muted-foreground">Platform API</dt>
                <dd className="font-mono text-foreground">v3</dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-muted-foreground">Environment</dt>
                <dd className="font-mono text-foreground">{health.application?.environment || '—'}</dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-muted-foreground">Uptime</dt>
                <dd className="font-mono text-foreground">
                  {health.application?.uptimeSeconds ?? 0}s
                </dd>
              </div>
            </dl>
          </section>

          <section className="rounded-[8px] border border-border bg-surface p-4 space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-sm font-semibold text-foreground flex items-center gap-2">
                <Database className="h-4 w-4 text-primary" /> MongoDB
              </span>
              <PlatformStatusBadge status={health.database?.status || 'unavailable'} />
            </div>
            <dl className="space-y-1.5 text-xs">
              <div className="flex justify-between">
                <dt className="text-muted-foreground">Connected</dt>
                <dd className="text-foreground">{health.database?.connected ? 'Yes' : 'No'}</dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-muted-foreground">Ping Latency</dt>
                <dd className="font-mono text-foreground">
                  {health.database?.latencyMs != null ? `${health.database.latencyMs} ms` : '—'}
                </dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-muted-foreground">Ready State</dt>
                <dd className="font-mono text-foreground">{health.database?.readyState ?? '—'}</dd>
              </div>
            </dl>
          </section>

          <section className="rounded-[8px] border border-border bg-surface p-4 space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-sm font-semibold text-foreground flex items-center gap-2">
                <Mail className="h-4 w-4 text-primary" /> Email Delivery
              </span>
              <PlatformStatusBadge status={health.emailProvider?.status || 'unconfigured'} />
            </div>
            <dl className="space-y-1.5 text-xs">
              <div className="flex justify-between">
                <dt className="text-muted-foreground">Provider</dt>
                <dd className="text-foreground">{health.emailProvider?.provider || '—'}</dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-muted-foreground">Checked At</dt>
                <dd className="text-foreground">
                  {health.application?.checkedAt
                    ? new Date(health.application.checkedAt).toLocaleTimeString()
                    : '—'}
                </dd>
              </div>
            </dl>
          </section>
        </div>
      )}

      {!loading && !health && !error && (
        <div className="p-8 text-center text-sm text-muted-foreground">
          <Activity className="h-6 w-6 mx-auto mb-2" />
          No health diagnostics available.
        </div>
      )}
    </div>
  );
}
