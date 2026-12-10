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
        requiredPermission: ['sales:read_own', 'sales:read_all', 'products:read', 'reports:read'],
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
        requiredPermission: 'products:read',
        groupLabel: 'Inventory',
        keywords: ['catalog', 'sku', 'stock', 'items'],
      },
      {
        id: 'categories',
        label: 'Categories',
        path: '/categories',
        icon: Layers,
        roles: ['admin'],
        requiredPermission: ['categories:read', 'categories:write'],
        groupLabel: 'Inventory',
        keywords: ['groups', 'classification'],
      },
      {
        id: 'suppliers',
        label: 'Suppliers',
        path: '/suppliers',
        icon: Truck,
        roles: ['admin'],
        requiredPermission: ['suppliers:read', 'suppliers:write'],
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
        requiredPermission: 'pos:operate',
        groupLabel: 'Commerce',
        keywords: ['pos', 'billing', 'checkout', 'cart', 'barcode'],
      },
      {
        id: 'sales',
        label: 'Sales',
        path: '/sales',
        icon: Receipt,
        roles: ['admin', 'staff'],
        requiredPermission: ['sales:read_own', 'sales:read_all'],
        groupLabel: 'Commerce',
        keywords: ['invoice', 'transactions', 'orders', 'history'],
      },
      {
        id: 'purchases',
        label: 'Purchases',
        path: '/purchases',
        icon: PackagePlus,
        roles: ['admin'],
        requiredPermission: ['purchases:read', 'purchases:write'],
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
        requiredPermission: 'reports:read',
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
        requiredPermission: ['products:read', 'sales:read_own', 'sales:read_all'],
        groupLabel: 'Administration',
        keywords: ['alerts', 'low stock'],
      },
      {
        id: 'company-employees',
        label: 'Employees',
        path: '/company/employees',
        icon: Users,
        roles: ['admin'],
        requiredPermission: 'staff:manage',
        groupLabel: 'Administration',
        keywords: ['employees', 'team', 'staff', 'permissions'],
      },
      {
        id: 'activity-logs',
        label: 'Activity Logs',
        path: '/activity-logs',
        icon: History,
        roles: ['admin'],
        requiredPermission: 'activity_logs:read',
        groupLabel: 'Administration',
        keywords: ['audit', 'trail'],
      },
      {
        id: 'settings',
        label: 'Settings',
        path: '/settings',
        icon: Settings,
        roles: ['admin'],
        requiredPermission: 'settings:manage',
        groupLabel: 'Administration',
        keywords: ['preferences', 'security', 'business profile'],
      },
    ],
  },
];

export function getAuthorizedNavGroups(roleOrContext = 'staff', explicitPermissions = null) {
  let normalizedRole = 'staff';
  let permissions = explicitPermissions;

  if (roleOrContext && typeof roleOrContext === 'object') {
    normalizedRole =
      roleOrContext.isAdmin ||
      roleOrContext.companyRole === 'company_admin' ||
      roleOrContext.role === 'admin'
        ? 'admin'
        : 'staff';
    permissions = Array.isArray(roleOrContext.permissions) ? roleOrContext.permissions : explicitPermissions;
  } else {
    normalizedRole = roleOrContext === 'admin' || roleOrContext === 'company_admin' ? 'admin' : 'staff';
  }

  return NAVIGATION_GROUPS.map((group) => ({
    ...group,
    items: group.items.filter((item) => {
      if (Array.isArray(permissions)) {
        if (normalizedRole === 'admin') {
          if (!item.requiredPermission || permissions.length === 0) return true;
          const reqList = Array.isArray(item.requiredPermission)
            ? item.requiredPermission
            : [item.requiredPermission];
          return reqList.some((p) => permissions.includes(p));
        }
        if (!item.requiredPermission) return false;
        const reqList = Array.isArray(item.requiredPermission)
          ? item.requiredPermission
          : [item.requiredPermission];
        return reqList.some((p) => permissions.includes(p));
      }
      return item.roles.includes(normalizedRole);
    }),
  })).filter((group) => group.items.length > 0);
}

export function getAuthorizedNavItems(roleOrContext = 'staff', explicitPermissions = null) {
  return getAuthorizedNavGroups(roleOrContext, explicitPermissions).flatMap((g) => g.items);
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
