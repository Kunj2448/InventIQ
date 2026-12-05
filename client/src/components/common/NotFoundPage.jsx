import React from 'react';
import { Link } from 'react-router-dom';
import { Home, Compass } from 'lucide-react';
import { Button } from '@/components/ui/Button';

export function NotFoundPage() {
  return (
    <div className="min-h-[80vh] flex flex-col items-center justify-center text-center p-4">
      <div className="w-12 h-12 rounded-[8px] bg-accent text-accent-foreground border border-border flex items-center justify-center mb-4">
        <Compass className="h-6 w-6" aria-hidden="true" />
      </div>
      <span className="text-xs font-mono font-semibold uppercase tracking-wider text-primary mb-1">
        404 Not Found
      </span>
      <h1 className="text-2xl font-semibold text-foreground mb-1.5">Page Not Found</h1>
      <p className="max-w-md text-muted-foreground text-xs sm:text-sm mb-6">
        The page you are looking for does not exist or has been moved.
      </p>
      <Link to="/dashboard">
        <Button variant="primary" size="md">
          <Home className="h-4 w-4" aria-hidden="true" />
          <span>Back to Dashboard</span>
        </Button>
      </Link>
    </div>
  );
}
