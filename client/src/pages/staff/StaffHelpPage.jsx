import React from 'react';
import { Link } from 'react-router-dom';
import { HelpCircle, Link2, ShieldCheck, KeyRound } from 'lucide-react';
import { useAuth, ACCESS_STATES } from '@/context/AuthContext';
import { Card, CardHeader, CardTitle, CardContent } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';

export function StaffHelpPage() {
  const { accessState } = useAuth();
  const isConnected = accessState === ACCESS_STATES.STAFF_READY;

  return (
    <div className="space-y-6 max-w-4xl">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight text-foreground">
          Help &amp; Support
        </h1>
        <p className="text-sm text-muted-foreground mt-1">
          Guidance on company connection IDs, membership permissions, and personal account security.
        </p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <Card className="border-border bg-surface">
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-semibold flex items-center gap-2">
              <Link2 className="h-4 w-4 text-primary" />
              Joining a Company
            </CardTitle>
          </CardHeader>
          <CardContent className="text-xs text-muted-foreground space-y-2">
            <p>
              Ask your Company Admin for the secret <strong>Company Connection ID</strong>. Submit
              a connection request and wait for approval — access activates once approved.
            </p>
            {!isConnected && (
              <Link to="/staff/connect">
                <Button type="button" variant="outline" size="sm">
                  Go to Connect to Company
                </Button>
              </Link>
            )}
          </CardContent>
        </Card>

        <Card className="border-border bg-surface">
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-semibold flex items-center gap-2">
              <ShieldCheck className="h-4 w-4 text-primary" />
              Permissions &amp; Access
            </CardTitle>
          </CardHeader>
          <CardContent className="text-xs text-muted-foreground space-y-2">
            <p>
              Your Company Admin controls which modules you can access (POS, Product Catalog, My
              Sales). If you need additional permissions, contact your Company Admin directly.
            </p>
          </CardContent>
        </Card>

        <Card className="border-border bg-surface md:col-span-2">
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-semibold flex items-center gap-2">
              <KeyRound className="h-4 w-4 text-primary" />
              Account &amp; Password Security
            </CardTitle>
          </CardHeader>
          <CardContent className="text-xs text-muted-foreground flex flex-wrap items-center justify-between gap-3">
            <p>
              Your InventIQ account belongs to you independently of any employer. You can update your
              password or sign out of all devices anytime.
            </p>
            <Link to="/staff/profile">
              <Button type="button" variant="outline" size="sm">
                <HelpCircle className="h-3.5 w-3.5 mr-1.5" />
                Open My Profile
              </Button>
            </Link>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
