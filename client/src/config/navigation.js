import {
  LayoutDashboard,
  Package,
  Layers,
  Truck,
  ShoppingCart,
  PackagePlus,
  Receipt,
  BarChart3,
  Users,
  Settings,
  Bell,
  History,
} from 'lucide-react';

/**
 * Centralized Role-Based Navigation & Route Metadata
 * Only includes active, implemented routes.
 */
export const NAVIGATION_GROUPS = [
  {
    id: 'overview',
    label: 'Overview',
    items: [
      {
        id: 'dashboard',
        label: 'Dashboard',
        path: '/dashboard',
        icon: LayoutDashboard,
        roles: ['admin', 'staff'],
        groupLabel: 'Overview',
        keywords: ['home', 'analytics', 'kpi', 'summary'],
      },
    ],
  },
  {
    id: 'inventory',
    label: 'Inventory',
    items: [
      {
        id: 'products',
        label: 'Products',
        path: '/products',
        icon: Package,
        roles: ['admin', 'staff'],
        groupLabel: 'Inventory',
        keywords: ['catalog', 'sku', 'stock', 'items'],
      },
      {
        id: 'categories',
        label: 'Categories',
        path: '/categories',
        icon: Layers,
        roles: ['admin'],
        groupLabel: 'Inventory',
        keywords: ['groups', 'classification'],
      },
      {
        id: 'suppliers',
        label: 'Suppliers',
        path: '/suppliers',
        icon: Truck,
        roles: ['admin'],
        groupLabel: 'Inventory',
        keywords: ['vendors', 'distributors'],
      },
    ],
  },
  {
    id: 'commerce',
    label: 'Commerce',
    items: [
      {
        id: 'pos',
        label: 'Point of Sale',
        path: '/pos',
        icon: ShoppingCart,
        roles: ['admin', 'staff'],
        groupLabel: 'Commerce',
        keywords: ['pos', 'billing', 'checkout', 'cart', 'barcode'],
      },
      {
        id: 'sales',
        label: 'Sales',
        path: '/sales',
        icon: Receipt,
        roles: ['admin', 'staff'],
        groupLabel: 'Commerce',
        keywords: ['invoice', 'transactions', 'orders', 'history'],
      },
      {
        id: 'purchases',
        label: 'Purchases',
        path: '/purchases',
        icon: PackagePlus,
        roles: ['admin'],
        groupLabel: 'Commerce',
        keywords: ['procurement', 'orders', 'stock-in'],
      },
    ],
  },
  {
    id: 'analytics',
    label: 'Analytics',
    items: [
      {
        id: 'reports',
        label: 'Reports',
        path: '/reports',
        icon: BarChart3,
        roles: ['admin'],
        groupLabel: 'Analytics',
        keywords: ['profit', 'cogs', 'csv', 'export'],
      },
    ],
  },
  {
    id: 'administration',
    label: 'Administration',
    items: [
      {
        id: 'notifications',
        label: 'Notifications',
        path: '/notifications',
        icon: Bell,
        roles: ['admin', 'staff'],
        groupLabel: 'Administration',
        keywords: ['alerts', 'low stock'],
      },
      {
        id: 'staff',
        label: 'Staff',
        path: '/staff',
        icon: Users,
        roles: ['admin'],
        groupLabel: 'Administration',
        keywords: ['employees', 'users', 'roles'],
      },
      {
        id: 'activity-logs',
        label: 'Activity Logs',
        path: '/activity-logs',
        icon: History,
        roles: ['admin'],
        groupLabel: 'Administration',
        keywords: ['audit', 'trail'],
      },
      {
        id: 'settings',
        label: 'Settings',
        path: '/settings',
        icon: Settings,
        roles: ['admin'],
        groupLabel: 'Administration',
        keywords: ['preferences', 'security', 'business profile'],
      },
    ],
  },
];

export function getAuthorizedNavGroups(role = 'staff') {
  const normalizedRole = role === 'admin' ? 'admin' : 'staff';
  return NAVIGATION_GROUPS.map((group) => ({
    ...group,
    items: group.items.filter((item) => item.roles.includes(normalizedRole)),
  })).filter((group) => group.items.length > 0);
}

export function getAuthorizedNavItems(role = 'staff') {
  return getAuthorizedNavGroups(role).flatMap((g) => g.items);
}

export function getRouteBreadcrumbMeta(pathname = '/dashboard') {
  const cleanPath = pathname.split('?')[0];
  const allItems = NAVIGATION_GROUPS.flatMap((g) => g.items);
  const exact = allItems.find((item) => cleanPath === item.path);
  if (exact) {
    if (exact.path === '/dashboard') {
      return [{ label: 'Dashboard', path: '/dashboard' }];
    }
    return [
      { label: exact.groupLabel, path: null },
      { label: exact.label, path: exact.path },
    ];
  }

  if (cleanPath === '/products/new') {
    return [
      { label: 'Inventory', path: null },
      { label: 'Products', path: '/products' },
      { label: 'New Product', path: '/products/new' },
    ];
  }
  if (/^\/products\/[^/]+\/edit$/.test(cleanPath)) {
    return [
      { label: 'Inventory', path: null },
      { label: 'Products', path: '/products' },
      { label: 'Edit Product', path: cleanPath },
    ];
  }
  if (cleanPath === '/purchases/new') {
    return [
      { label: 'Commerce', path: null },
      { label: 'Purchases', path: '/purchases' },
      { label: 'Record Stock Receipt', path: '/purchases/new' },
    ];
  }

  // Fallback for nested paths (filtering out raw 24-char ObjectIds)
  const segments = cleanPath.split('/').filter(Boolean);
  return segments
    .filter((seg) => !/^[0-9a-fA-F]{24}$/.test(seg))
    .map((seg, idx, arr) => ({
      label: seg.replace(/-/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase()),
      path: `/${arr.slice(0, idx + 1).join('/')}`,
    }));
}
