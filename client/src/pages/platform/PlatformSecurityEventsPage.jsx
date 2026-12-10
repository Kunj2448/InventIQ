import React, { useCallback, useEffect, useState } from 'react';
import { ShieldAlert, Search, RefreshCw } from 'lucide-react';
import platformService from '@/services/platformService';
import {
  PlatformStatusBadge,
  PlatformPagination,
  formatPlatformActionLabel,
} from '@/components/platform/PlatformComponents';
import { Button } from '@/components/ui/Button';

export function PlatformSecurityEventsPage() {
  const [searchInput, setSearchInput] = useState('');
  const [page, setPage] = useState(1);
  const [items, setItems] = useState([]);
  const [pagination, setPagination] = useState({ page: 1, totalPages: 1, total: 0 });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const loadEvents = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await platformService.getSecurityEvents({
        page,
        limit: 15,
        search: searchInput.trim() || undefined,
      });
      const payload = res?.data || res;
      setItems(payload?.items || []);
      setPagination(payload?.pagination || { page: 1, totalPages: 1, total: 0 });
    } catch (err) {
      setError(err?.response?.data?.message || err?.message || 'Failed to load security events.');
    } finally {
      setLoading(false);
    }
  }, [page, searchInput]);

  useEffect(() => {
    const timer = setTimeout(loadEvents, 200);
    return () => clearTimeout(timer);
  }, [loadEvents]);

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-foreground">
            Security Events
          </h1>
          <p className="text-sm text-muted-foreground mt-1">
            Monitor authentication failures, MFA denials, token reuse alerts, and access violations.
          </p>
        </div>
        <Button type="button" variant="outline" size="sm" onClick={loadEvents} disabled={loading}>
          <RefreshCw className={`h-3.5 w-3.5 mr-1.5 ${loading ? 'animate-spin' : ''}`} />
          Refresh
        </Button>
      </div>

      <div className="rounded-[8px] border border-border bg-surface p-3">
        <div className="relative">
          <Search className="h-4 w-4 text-muted-foreground absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="search"
            value={searchInput}
            onChange={(e) => {
              setSearchInput(e.target.value);
              setPage(1);
            }}
            placeholder="Search security events by action or description..."
            aria-label="Search security events"
            className="w-full h-9 pl-9 pr-3 rounded-[6px] border border-border bg-background text-sm text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-primary/30"
          />
        </div>
      </div>

      {error && (
        <div
          role="alert"
          className="rounded-[8px] border border-red-200 dark:border-red-900 bg-red-50 dark:bg-red-950/30 p-4 flex items-center justify-between"
        >
          <span className="text-sm text-red-700 dark:text-red-300">{error}</span>
          <Button type="button" variant="outline" size="sm" onClick={loadEvents}>
            Retry
          </Button>
        </div>
      )}

      <div className="rounded-[8px] border border-border bg-surface overflow-hidden">
        {loading && items.length === 0 ? (
          <div className="p-8 text-center text-sm text-muted-foreground">
            Loading security events...
          </div>
        ) : items.length === 0 ? (
          <div className="p-10 text-center space-y-2">
            <ShieldAlert className="h-8 w-8 text-muted-foreground mx-auto" />
            <div className="text-sm font-medium text-foreground">No security events</div>
            <p className="text-xs text-muted-foreground">
              No matching security alerts were recorded.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-muted/40 text-xs text-muted-foreground">
                <tr>
                  <th className="text-left px-4 py-3 font-medium">Event</th>
                  <th className="text-left px-4 py-3 font-medium">Severity</th>
                  <th className="text-left px-4 py-3 font-medium">Account</th>
                  <th className="text-left px-4 py-3 font-medium">Description</th>
                  <th className="text-left px-4 py-3 font-medium">Timestamp</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {items.map((ev) => (
                  <tr key={ev.id} className="hover:bg-muted/20">
                    <td className="px-4 py-3">
                      <div className="text-xs font-medium text-foreground">
                        {formatPlatformActionLabel(ev.action)}
                      </div>
                      <div className="text-[11px] font-mono text-muted-foreground">{ev.action}</div>
                    </td>
                    <td className="px-4 py-3">
                      <PlatformStatusBadge status={ev.severity} />
                    </td>
                    <td className="px-4 py-3 text-xs text-muted-foreground">
                      {ev.account ? `${ev.account.fullName} (${ev.account.email})` : 'System'}
                    </td>
                    <td className="px-4 py-3 text-xs text-foreground">{ev.description}</td>
                    <td className="px-4 py-3 text-xs text-muted-foreground whitespace-nowrap">
                      {new Date(ev.createdAt).toLocaleString()}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        <PlatformPagination pagination={pagination} onPageChange={setPage} />
      </div>
    </div>
  );
}
