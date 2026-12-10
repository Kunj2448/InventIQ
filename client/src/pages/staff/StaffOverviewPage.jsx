import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  CheckCircle2,
  Link2,
  User as UserIcon,
  Clock,
  ArrowRight,
  ShieldCheck,
} from 'lucide-react';
import { useAuth, ACCESS_STATES } from '@/context/AuthContext';
import authService from '@/services/authService';
import { formatDateTime } from '@/utils/formatters';
import { Card, CardHeader, CardTitle, CardDescription, CardContent } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';

export function StaffOverviewPage() {
  const { user, accessState } = useAuth();
  const [currentRequest, setCurrentRequest] = useState(null);
  const [history, setHistory] = useState([]);
  const [loading, setLoading] = useState(true);

  const displayName = user?.fullName || user?.name || 'Team Member';
  const isPending = accessState === ACCESS_STATES.CONNECTION_PENDING || currentRequest?.status === 'pending';

  useEffect(() => {
    let active = true;
    authService
      .listMyConnectionRequests()
      .then((res) => {
        if (!active) return;
        const data = res?.data || {};
        setCurrentRequest(data.currentRequest || null);
        setHistory(Array.isArray(data.history) ? data.history.slice(0, 3) : []);
      })
      .catch(() => {})
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  return (
    <div className="space-y-6 max-w-4xl">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-foreground">
            Welcome, {displayName}
          </h1>
          <p className="text-sm text-muted-foreground mt-1">
            Connecting to an employer company is required before accessing business operations.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link to="/staff/connect">
            <Button type="button" size="sm">
              <Link2 className="h-3.5 w-3.5 mr-1.5" />
              Connect to Company
            </Button>
          </Link>
          <Link to="/staff/profile">
            <Button type="button" variant="outline" size="sm">
              <UserIcon className="h-3.5 w-3.5 mr-1.5" />
              My Profile
            </Button>
          </Link>
        </div>
      </div>

      {/* Status Summary */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <Card className="border-border bg-surface">
          <CardContent className="p-4 space-y-1">
            <p className="text-xs text-muted-foreground">Account Verification</p>
            <p className="text-sm font-semibold text-emerald-600 dark:text-emerald-400 flex items-center gap-1.5">
              <CheckCircle2 className="h-4 w-4" /> Verified
            </p>
            <p className="text-[11px] text-muted-foreground truncate">{user?.email || ''}</p>
          </CardContent>
        </Card>

        <Card className="border-border bg-surface">
          <CardContent className="p-4 space-y-1">
            <p className="text-xs text-muted-foreground">Company Connection</p>
            <p className="text-sm font-semibold text-foreground">
              {isPending ? 'Pending Approval' : 'Not Connected'}
            </p>
            <p className="text-[11px] text-muted-foreground">
              {isPending
                ? 'Awaiting Company Admin review'
                : 'No active company membership'}
            </p>
          </CardContent>
        </Card>

        <Card className="border-border bg-surface">
          <CardContent className="p-4 space-y-1">
            <p className="text-xs text-muted-foreground">Latest Request</p>
            <p className="text-sm font-semibold text-foreground capitalize">
              {loading ? 'Checking...' : currentRequest?.status || 'None'}
            </p>
            <p className="text-[11px] text-muted-foreground truncate">
              {currentRequest?.companyName || 'Submit a Company Connection ID to join'}
            </p>
          </CardContent>
        </Card>
      </div>

      {/* 3-Step Connection Guide */}
      <Card className="border-border bg-surface">
        <CardHeader className="pb-3">
          <CardTitle className="text-base font-semibold flex items-center gap-2">
            <ShieldCheck className="h-4 w-4 text-primary" />
            How Company Connection Works
          </CardTitle>
          <CardDescription className="text-xs">
            Follow these three steps to join your employer&apos;s InventIQ workspace.
          </CardDescription>
        </CardHeader>
        <CardContent className="grid grid-cols-1 md:grid-cols-3 gap-3 text-xs">
          <div className="rounded-[6px] border border-border bg-background p-3.5 space-y-1">
            <span className="inline-flex h-5 w-5 items-center justify-center rounded-full bg-primary/10 text-primary font-semibold text-[11px]">
              1
            </span>
            <p className="font-semibold text-foreground">Obtain a Company Connection ID</p>
            <p className="text-muted-foreground">
              Ask your Company Admin for the secret Connection ID (separate from the Public Company ID).
            </p>
          </div>
          <div className="rounded-[6px] border border-border bg-background p-3.5 space-y-1">
            <span className="inline-flex h-5 w-5 items-center justify-center rounded-full bg-primary/10 text-primary font-semibold text-[11px]">
              2
            </span>
            <p className="font-semibold text-foreground">Submit a Connection Request</p>
            <p className="text-muted-foreground">
              Preview the company identity and confirm your request to join.
            </p>
          </div>
          <div className="rounded-[6px] border border-border bg-background p-3.5 space-y-1">
            <span className="inline-flex h-5 w-5 items-center justify-center rounded-full bg-primary/10 text-primary font-semibold text-[11px]">
              3
            </span>
            <p className="font-semibold text-foreground">Wait for Admin Approval</p>
            <p className="text-muted-foreground">
              Once approved, your Employee ID and assigned permissions activate automatically.
            </p>
          </div>
        </CardContent>
      </Card>

      {/* Recent Connection Activity */}
      <Card className="border-border bg-surface">
        <CardHeader className="pb-2 flex flex-row items-center justify-between">
          <CardTitle className="text-sm font-semibold">Recent Connection Activity</CardTitle>
          <Link to="/staff/requests" className="text-xs text-primary hover:underline inline-flex items-center gap-1">
            View all <ArrowRight className="h-3 w-3" />
          </Link>
        </CardHeader>
        <CardContent>
          {loading ? (
            <p className="text-xs text-muted-foreground py-3">Loading connection activity...</p>
          ) : !currentRequest && history.length === 0 ? (
            <p className="text-xs text-muted-foreground py-3">
              No connection requests submitted yet.
            </p>
          ) : (
            <ul className="divide-y divide-border text-xs">
              {[...(currentRequest ? [currentRequest] : []), ...history]
                .slice(0, 4)
                .map((item) => (
                  <li key={item.id} className="py-2.5 flex items-center justify-between gap-3">
                    <div>
                      <p className="font-medium text-foreground">{item.companyName || 'Company'}</p>
                      <p className="text-[11px] text-muted-foreground capitalize">
                        Status: {item.status}
                      </p>
                    </div>
                    <span className="text-[11px] text-muted-foreground inline-flex items-center gap-1">
                      <Clock className="h-3 w-3" />
                      {formatDateTime(item.requestedAt || item.createdAt)}
                    </span>
                  </li>
                ))}
            </ul>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
