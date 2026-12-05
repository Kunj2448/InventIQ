import React from 'react';
import { Link, useLocation } from 'react-router-dom';
import { ChevronRight, Home } from 'lucide-react';
import { getRouteBreadcrumbMeta } from '@/config/navigation';

/**
 * Breadcrumb Component
 * Semantic, accessible breadcrumbs driven by centralized route metadata.
 */
export function Breadcrumb({ items, className = 'mb-2' }) {
  const location = useLocation();
  const breadcrumbItems = items || getRouteBreadcrumbMeta(location.pathname);

  return (
    <nav className={`flex items-center space-x-1.5 text-xs text-muted-foreground min-w-0 ${className}`} aria-label="Breadcrumb">
      <Link
        to="/dashboard"
        aria-label="Dashboard home"
        className="inline-flex items-center gap-1 hover:text-foreground transition-colors shrink-0"
      >
        <Home className="h-3.5 w-3.5" aria-hidden="true" />
        <span className="hidden sm:inline">Home</span>
      </Link>

      {breadcrumbItems.map((item, index) => {
        const isLast = index === breadcrumbItems.length - 1;
        return (
          <React.Fragment key={`${item.label}-${index}`}>
            <ChevronRight className="h-3.5 w-3.5 text-muted-foreground/70 shrink-0" aria-hidden="true" />
            {isLast || !item.path ? (
              <span
                aria-current={isLast ? 'page' : undefined}
                className={`truncate ${isLast ? 'font-semibold text-foreground' : 'text-muted-foreground'}`}
              >
                {item.label}
              </span>
            ) : (
              <Link
                to={item.path}
                className="hover:text-foreground transition-colors truncate"
              >
                {item.label}
              </Link>
            )}
          </React.Fragment>
        );
      })}
    </nav>
  );
}
