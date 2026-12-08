import React from 'react';
import { Shield, LogOut } from 'lucide-react';
import { useAuth } from '@/context/AuthContext';
import { Card, CardHeader, CardTitle, CardDescription, CardContent } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';

export function AccessStatePlaceholderPage({ title, description }) {
  const { user, accessState, logout } = useAuth();

  return (
    <div className="min-h-screen bg-background flex items-center justify-center p-6">
      <Card className="w-full max-w-md border-border bg-surface shadow-[var(--iq-shadow-sm)]">
        <CardHeader className="space-y-2">
          <div className="h-10 w-10 rounded-[8px] bg-primary/10 text-primary flex items-center justify-center">
            <Shield className="h-5 w-5" aria-hidden="true" />
          </div>
          <CardTitle className="text-lg font-semibold text-foreground">{title}</CardTitle>
          <CardDescription className="text-xs text-muted-foreground leading-relaxed">
            {description}
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="rounded-md border border-border bg-muted/40 p-3 text-xs space-y-1">
            <div className="flex justify-between">
              <span className="text-muted-foreground">Account</span>
              <span className="font-medium text-foreground">{user?.email}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-muted-foreground">Access State</span>
              <span className="font-mono text-[11px] font-semibold text-foreground">{accessState}</span>
            </div>
          </div>
          <Button type="button" variant="outline" className="w-full" onClick={logout}>
            <LogOut className="h-4 w-4 mr-2" aria-hidden="true" />
            Sign Out
          </Button>
        </CardContent>
      </Card>
    </div>
  );
}
