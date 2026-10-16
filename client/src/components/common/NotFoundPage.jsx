import React from 'react';
import { Link } from 'react-router-dom';
import { Home, Compass } from 'lucide-react';
import { Button } from '@/components/ui/Button';

export function NotFoundPage() {
  return (
    <div className="min-h-[80vh] flex flex-col items-center justify-center text-center p-4">
      <div className="w-16 h-16 rounded-2xl bg-blue-50 text-blue-600 flex items-center justify-center mb-4 ring-8 ring-blue-50/50">
        <Compass className="h-8 w-8 animate-pulse" />
      </div>
      <span className="text-sm font-semibold uppercase tracking-wider text-blue-600 mb-1">404 Error</span>
      <h1 className="text-3xl font-extrabold text-slate-900 mb-2">Page Not Found</h1>
      <p className="max-w-md text-slate-500 text-sm mb-6">
        Sorry, the page you are looking for doesn't exist or has been moved to another URL.
      </p>
      <Link to="/dashboard">
        <Button variant="primary">
          <Home className="h-4 w-4 mr-2" />
          Back to Dashboard
        </Button>
      </Link>
    </div>
  );
}
