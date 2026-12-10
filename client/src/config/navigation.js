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
  ArrowLeftRight,
  UserPlus,
  KeyRound,
  UserCog,
  Building2,
  HelpCircle,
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
        roles: ['admin', 'staff'],
        requiredPermission: ['categories:read', 'categories:write'],
        groupLabel: 'Inventory',
        keywords: ['groups', 'classification'],
      },
      {
        id: 'stock-movements',
        label: 'Stock Movements',
        path: '/inventory/ledger',
        icon: ArrowLeftRight,
        roles: ['admin', 'staff'],
        requiredPermission: 'inventory:read',
        groupLabel: 'Inventory',
        keywords: ['ledger', 'stock', 'movements', 'audit'],
      },
    ],
  },
  {
    id: 'transactions',
    label: 'Transactions',
    items: [
      {
        id: 'pos',
        label: 'Point of Sale',
        path: '/pos',
        icon: ShoppingCart,
        roles: ['admin', 'staff'],
        requiredPermission: 'pos:operate',
        groupLabel: 'Transactions',
        keywords: ['pos', 'billing', 'checkout', 'cart', 'barcode'],
      },
      {
        id: 'sales',
        label: 'Sales',
        staffLabel: 'My Sales',
        path: '/sales',
        icon: Receipt,
        roles: ['admin', 'staff'],
        requiredPermission: ['sales:read_own', 'sales:read_all'],
        groupLabel: 'Transactions',
        keywords: ['invoice', 'transactions', 'orders', 'history'],
      },
      {
        id: 'purchases',
        label: 'Purchases',
        path: '/purchases',
        icon: PackagePlus,
        roles: ['admin'],
        requiredPermission: ['purchases:read', 'purchases:write'],
        groupLabel: 'Transactions',
        keywords: ['procurement', 'orders', 'stock-in'],
      },
    ],
  },
  {
    id: 'business',
    label: 'Business',
    items: [
      {
        id: 'suppliers',
        label: 'Suppliers',
        path: '/suppliers',
        icon: Truck,
        roles: ['admin'],
        requiredPermission: ['suppliers:read', 'suppliers:write'],
        groupLabel: 'Business',
        keywords: ['vendors', 'distributors'],
      },
      {
        id: 'reports',
        label: 'Reports',
        path: '/reports',
        icon: BarChart3,
        roles: ['admin'],
        requiredPermission: 'reports:read',
        groupLabel: 'Business',
        keywords: ['profit', 'cogs', 'csv', 'export'],
      },
    ],
  },
  {
    id: 'team-management',
    label: 'Team Management',
    items: [
      {
        id: 'company-employees',
        label: 'Employees',
        path: '/company/employees',
        icon: Users,
        roles: ['admin'],
        requiredPermission: 'staff:manage',
        groupLabel: 'Team Management',
        keywords: ['employees', 'team', 'staff', 'permissions'],
      },
      {
        id: 'company-requests',
        label: 'Connection Requests',
        path: '/company/requests',
        icon: UserPlus,
        roles: ['admin'],
        requiredPermission: 'staff:manage',
        groupLabel: 'Team Management',
        keywords: ['requests', 'onboarding', 'approve'],
      },
      {
        id: 'company-connection-id',
        label: 'Company Connection ID',
        path: '/company/connection-id',
        icon: KeyRound,
        roles: ['admin'],
        requiredPermission: 'staff:manage',
        groupLabel: 'Team Management',
        keywords: ['connection', 'invite', 'code', 'rotate'],
      },
    ],
  },
  {
    id: 'monitoring',
    label: 'Monitoring',
    items: [
      {
        id: 'notifications',
        label: 'Notifications',
        path: '/notifications',
        icon: Bell,
        roles: ['admin', 'staff'],
        requiredPermission: ['products:read', 'sales:read_own', 'sales:read_all'],
        groupLabel: 'Monitoring',
        keywords: ['alerts', 'low stock'],
      },
      {
        id: 'activity-logs',
        label: 'Activity Logs',
        path: '/activity-logs',
        icon: History,
        roles: ['admin'],
        requiredPermission: 'activity_logs:read',
        groupLabel: 'Monitoring',
        keywords: ['audit', 'trail'],
      },
    ],
  },
  {
    id: 'configuration',
    label: 'Configuration',
    items: [
      {
        id: 'settings',
        label: 'Company Settings',
        path: '/settings',
        icon: Settings,
        roles: ['admin'],
        requiredPermission: 'settings:manage',
        groupLabel: 'Configuration',
        keywords: ['preferences', 'security', 'business profile'],
      },
    ],
  },
  {
    id: 'account',
    label: 'Account',
    items: [
      {
        id: 'account-profile',
        label: 'My Profile & Security',
        path: '/account/profile',
        icon: UserCog,
        roles: ['admin'],
        adminOnly: true,
        requiredPermission: ['sales:read_own', 'sales:read_all', 'products:read', 'reports:read'],
        groupLabel: 'Account',
        keywords: ['profile', 'password', 'security', 'session'],
      },
      {
        id: 'staff-company',
        label: 'My Company',
        path: '/staff/company',
        icon: Building2,
        roles: ['staff'],
        allowStaffWithoutPermission: true,
        groupLabel: 'Account',
        keywords: ['company', 'membership', 'employee id', 'permissions'],
      },
      {
        id: 'staff-profile',
        label: 'My Profile',
        path: '/staff/profile',
        icon: UserCog,
        roles: ['staff'],
        allowStaffWithoutPermission: true,
        groupLabel: 'Account',
        keywords: ['profile', 'password', 'security'],
      },
      {
        id: 'staff-settings',
        label: 'Personal Settings',
        path: '/staff/settings',
        icon: Settings,
        roles: ['staff'],
        allowStaffWithoutPermission: true,
        groupLabel: 'Account',
        keywords: ['theme', 'preferences', 'personal'],
      },
      {
        id: 'staff-help',
        label: 'Help & Support',
        path: '/staff/help',
        icon: HelpCircle,
        roles: ['staff'],
        allowStaffWithoutPermission: true,
        groupLabel: 'Account',
        keywords: ['help', 'support', 'guide'],
      },
    ],
  },
];

export function getAuthorizedNavGroups(roleOrContext = 'staff', explicitPermissions = null) {
  let normalizedRole = 'staff';
  let permissions = explicitPermissions;
  let includeStaffAccount = false;

  if (roleOrContext && typeof roleOrContext === 'object') {
    normalizedRole =
      roleOrContext.isAdmin ||
      roleOrContext.companyRole === 'company_admin' ||
      roleOrContext.role === 'admin'
        ? 'admin'
        : 'staff';
    permissions = Array.isArray(roleOrContext.permissions) ? roleOrContext.permissions : explicitPermissions;
    includeStaffAccount = Boolean(roleOrContext.includeStaffAccount);
  } else {
    normalizedRole = roleOrContext === 'admin' || roleOrContext === 'company_admin' ? 'admin' : 'staff';
  }

  return NAVIGATION_GROUPS.map((group) => ({
    ...group,
    items: group.items
      .filter((item) => {
        if (normalizedRole === 'admin' && !item.roles.includes('admin')) return false;
        if (item.adminOnly && normalizedRole !== 'admin') return false;
        if (Array.isArray(permissions)) {
          if (normalizedRole === 'admin') {
            if (!item.requiredPermission || permissions.length === 0) return true;
            const reqList = Array.isArray(item.requiredPermission)
              ? item.requiredPermission
              : [item.requiredPermission];
            return reqList.some((p) => permissions.includes(p));
          }
          if (item.allowStaffWithoutPermission) {
            return includeStaffAccount;
          }
          if (!item.requiredPermission) return false;
          const reqList = Array.isArray(item.requiredPermission)
            ? item.requiredPermission
            : [item.requiredPermission];
          return reqList.some((p) => permissions.includes(p));
        }
        return item.roles.includes(normalizedRole);
      })
      .map((item) =>
        normalizedRole === 'staff' && item.staffLabel
          ? { ...item, label: item.staffLabel }
          : item
      ),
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
