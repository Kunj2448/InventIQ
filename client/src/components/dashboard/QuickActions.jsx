import React from 'react';
import { Link } from 'react-router-dom';
import { ShoppingCart, PackagePlus, ClipboardList, BarChart3, Boxes } from 'lucide-react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/Card';

/**
 * QuickActions
 * Role-specific shortcuts to authorized operational workflows.
 */
export function QuickActions({ isAdmin = false }) {
  const actions = isAdmin
    ? [
        {
          to: '/pos',
          label: 'New Sale (POS)',
          hint: 'Create invoice',
          icon: ShoppingCart,
          primary: true,
        },
        {
          to: '/purchases',
          label: 'Record Purchase',
          hint: 'Restock inventory',
          icon: ClipboardList,
        },
        {
          to: '/products',
          label: 'Manage Products',
          hint: 'Catalog & pricing',
          icon: PackagePlus,
        },
        {
          to: '/reports',
          label: 'Business Reports',
          hint: 'Financial exports',
          icon: BarChart3,
        },
      ]
    : [
        {
          to: '/pos',
          label: 'New Sale (POS)',
          hint: 'Create customer bill',
          icon: ShoppingCart,
          primary: true,
        },
        {
          to: '/products',
          label: 'Browse Inventory',
          hint: 'Check stock & prices',
          icon: Boxes,
        },
      ];

  return (
    <Card>
      <CardHeader className="pb-3">
        <CardTitle>Quick Actions</CardTitle>
        <CardDescription>Shortcuts to your most frequent daily workflows</CardDescription>
      </CardHeader>
      <CardContent>
        <div
          className={`grid gap-2.5 ${
            isAdmin ? 'grid-cols-1 sm:grid-cols-2 lg:grid-cols-4' : 'grid-cols-1 sm:grid-cols-2'
          }`}
        >
          {actions.map((action) => {
            const Icon = action.icon;
            return (
              <Link
                key={action.to}
                to={action.to}
                className={`flex items-center gap-3 p-3 rounded-lg border transition-colors ${
                  action.primary
                    ? 'border-primary/30 bg-accent/60 hover:bg-accent text-foreground'
                    : 'border-border bg-surface hover:bg-muted/40 text-foreground'
                }`}
              >
                <span
                  className={`h-9 w-9 rounded-md flex items-center justify-center shrink-0 ${
                    action.primary
                      ? 'bg-primary text-primary-foreground'
                      : 'bg-muted text-muted-foreground'
                  }`}
                >
                  <Icon className="h-4 w-4" aria-hidden="true" />
                </span>
                <div className="min-w-0">
                  <p className="text-xs font-semibold truncate">{action.label}</p>
                  <p className="text-[11px] text-muted-foreground truncate">{action.hint}</p>
                </div>
              </Link>
            );
          })}
        </div>
      </CardContent>
    </Card>
  );
}
