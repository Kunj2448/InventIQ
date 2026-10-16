import React from 'react';
import { Link, useLocation } from 'react-router-dom';
import { ChevronRight, Home } from 'lucide-react';

/**
 * Breadcrumb Component
 * Generates dynamic navigation path based on current URL location.
 */
export function Breadcrumb({ items }) {
  const location = useLocation();

  // Generate breadcrumb items automatically if not explicitly provided
  const pathnames = location.pathname.split('/').filter((x) => x);
  const breadcrumbItems = items || pathnames.map((name, index) => {
    const routeTo = `/${pathnames.slice(0, index + 1).join('/')}`;
    const formattedName = name.charAt(0).toUpperCase() + name.slice(1).replace('-', ' ');
    return { label: formattedName, path: routeTo };
  });

  return (
    <nav className="flex items-center space-x-2 text-xs text-slate-500 mb-2" aria-label="Breadcrumb">
      <Link
        to="/dashboard"
        className="flex items-center space-x-1 hover:text-blue-600 transition-colors"
      >
        <Home className="h-3.5 w-3.5" />
        <span>Home</span>
      </Link>

      {breadcrumbItems.map((item, index) => {
        const isLast = index === breadcrumbItems.length - 1;
        return (
          <React.Fragment key={item.path || index}>
            <ChevronRight className="h-3.5 w-3.5 text-slate-400" />
            {isLast ? (
              <span className="font-semibold text-slate-800 capitalize">{item.label}</span>
            ) : (
              <Link
                to={item.path}
                className="hover:text-blue-600 transition-colors capitalize"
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
