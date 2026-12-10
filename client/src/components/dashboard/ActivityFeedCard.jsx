import React from 'react';
import { Link } from 'react-router-dom';
import { Clock, ArrowUpRight } from 'lucide-react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/Card';
import { EmptyState } from '@/components/common/EmptyState';
import { formatCurrency, formatDateTime } from '@/utils/formatters';

function formatActivityDescription(raw = '', currency = 'INR') {
  const text = String(raw || '').trim();
  if (!text) return 'Activity recorded';
  if (/signed in.*COMPANY_ADMIN_READY/i.test(text)) return 'Signed in to the company workspace';
  if (/signed in.*STAFF_READY/i.test(text)) return 'Staff member signed in to the workspace';
  if (/Created active Staff membership/i.test(text)) return 'Staff member joined the company';
  if (/Generated new Company Connection ID/i.test(text)) return 'Company connection ID generated';
  if (/Rotated Company Connection ID/i.test(text)) return 'Company connection ID rotated';
  if (/Revoked Company Connection ID/i.test(text)) return 'Company connection ID revoked';
  if (/Approved Staff connection request/i.test(text)) return 'Staff connection request approved';
  if (/submitted a connection request/i.test(text)) return 'New staff connection request received';
  return text.replace(
    /\b(for|amount|total)\s+(\d+(?:\.\d+)?)\b/gi,
    (_, kw, num) => `${kw} ${formatCurrency(Number(num), true, currency)}`
  );
}

export function ActivityFeedCard({ activities = [], timeZone = 'Asia/Kolkata', isAdmin = false }) {
  return (
    <Card className="h-full flex flex-col">
      <CardHeader className="pb-3">
        <div className="flex items-center justify-between gap-2">
          <CardTitle className="flex items-center gap-2 text-sm">
            <Clock className="h-4 w-4 text-primary" aria-hidden="true" />
            <span>Recent Activity</span>
          </CardTitle>
          {isAdmin && (
            <Link
              to="/activity-logs"
              className="inline-flex items-center gap-1 text-xs font-medium text-primary hover:underline"
            >
              <span>Audit log</span>
              <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
            </Link>
          )}
        </div>
      </CardHeader>

      <CardContent className="flex-1">
        {!Array.isArray(activities) || activities.length === 0 ? (
          <EmptyState
            title="No recent activity"
            description="Recent inventory, sales, and system events will appear here."
          />
        ) : (
          <div className="divide-y divide-border text-xs">
            {activities.map((log) => (
              <div key={log._id} className="py-2.5 space-y-0.5">
                <p className="text-foreground font-medium">
                  {formatActivityDescription(log.description)}
                </p>
                <p className="text-[11px] text-muted-foreground">
                  {log.user?.fullName || 'System'} · {formatDateTime(log.createdAt, timeZone)}
                </p>
              </div>
            ))}
          </div>
        )}
      </CardContent>
    </Card>
  );
}
