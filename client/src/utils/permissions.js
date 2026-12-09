export const DEFAULT_STAFF_PERMISSIONS = [
  'products:read',
  'categories:read',
  'pos:operate',
  'sales:read_own',
];

export const PERMISSION_LABELS = {
  'products:read': 'View Products',
  'products:write': 'Manage Products',
  'products:export': 'Export Products',
  'categories:read': 'View Categories',
  'categories:write': 'Manage Categories',
  'suppliers:read': 'View Suppliers',
  'suppliers:write': 'Manage Suppliers',
  'pos:operate': 'Operate Point of Sale',
  'sales:read_own': 'View Own Sales',
  'sales:read_all': 'View Company Sales',
  'sales:manage': 'Manage Sales Operations',
  'purchases:read': 'View Purchases',
  'purchases:write': 'Manage Purchases',
  'inventory:read': 'View Inventory Movements',
  'inventory:adjust': 'Manage Stock Adjustments',
  'reports:read': 'View Reports',
  'reports:export': 'Export Reports',
  'activity_logs:read': 'View Activity Logs',
  'staff:manage': 'Manage Employees',
  'requests:manage': 'Manage Connection Requests',
  'settings:manage': 'Manage Company Settings',
};

export const PERMISSION_DESCRIPTIONS = {
  'products:read': 'Browse product catalog, SKUs, stock levels, and retail prices.',
  'products:write': 'Create, edit, and archive company products.',
  'products:export': 'Download product catalog CSV exports.',
  'categories:read': 'View product categories.',
  'categories:write': 'Create, rename, and remove product categories.',
  'suppliers:read': 'View supplier directory and contact details.',
  'suppliers:write': 'Create and update company suppliers.',
  'pos:operate': 'Create retail Point of Sale checkout transactions.',
  'sales:read_own': 'View sales invoices created by this employee.',
  'sales:read_all': 'View all company sales invoices across employees.',
  'sales:manage': 'Edit or cancel permitted company sales transactions.',
  'purchases:read': 'View supplier purchase orders and verified payment totals.',
  'purchases:write': 'Create, edit, record payments, or cancel purchase orders.',
  'inventory:read': 'View stock movement ledger entries.',
  'inventory:adjust': 'Record manual stock adjustments (damage, audit, restock).',
  'reports:read': 'View sales, purchase, inventory, and profit analytics.',
  'reports:export': 'Export financial reports to CSV/XLSX.',
  'activity_logs:read': 'Inspect company activity and audit trails.',
  'staff:manage': 'Company Admin only — manage team memberships.',
  'requests:manage': 'Company Admin only — approve or reject connection requests.',
  'settings:manage': 'Company Admin only — configure company settings.',
};

export const SENSITIVE_PERMISSIONS = new Set([
  'products:export',
  'sales:read_all',
  'sales:manage',
  'purchases:read',
  'purchases:write',
  'inventory:adjust',
  'reports:read',
  'reports:export',
]);

export const PERMISSION_DEPENDENCIES = {
  'products:write': ['products:read'],
  'products:export': ['products:read'],
  'categories:write': ['categories:read'],
  'suppliers:write': ['suppliers:read'],
  'pos:operate': ['products:read', 'categories:read'],
  'sales:manage': ['sales:read_all'],
  'purchases:write': ['purchases:read', 'suppliers:read', 'products:read'],
  'inventory:adjust': ['inventory:read', 'products:read'],
  'reports:export': ['reports:read'],
};

export const PERMISSION_GROUPS = [
  {
    id: 'products_inventory',
    label: 'Products & Inventory',
    description: 'Catalog visibility, editing, categories, and stock movements.',
    permissions: [
      'products:read',
      'products:write',
      'products:export',
      'categories:read',
      'categories:write',
      'inventory:read',
      'inventory:adjust',
    ],
  },
  {
    id: 'sales',
    label: 'Sales & Point of Sale',
    description: 'POS checkout and sales history access.',
    permissions: ['pos:operate', 'sales:read_own', 'sales:read_all', 'sales:manage'],
  },
  {
    id: 'purchases_suppliers',
    label: 'Purchases & Suppliers',
    description: 'Vendor directory and wholesale purchase cost records.',
    permissions: ['suppliers:read', 'suppliers:write', 'purchases:read', 'purchases:write'],
  },
  {
    id: 'reports_audit',
    label: 'Reports & Financial Information',
    description: 'Profit margins, exports, and company audit logs.',
    permissions: ['reports:read', 'reports:export', 'activity_logs:read'],
  },
];

export const PERMISSION_PRESETS = [
  {
    id: 'basic_staff',
    label: 'Basic Staff',
    description: 'Standard POS cashier defaults without financial or purchase visibility.',
    permissions: ['products:read', 'categories:read', 'pos:operate', 'sales:read_own'],
  },
  {
    id: 'sales_staff',
    label: 'Sales Staff',
    description: 'Full POS and company sales visibility without purchase cost access.',
    permissions: [
      'products:read',
      'categories:read',
      'pos:operate',
      'sales:read_own',
      'sales:read_all',
      'sales:manage',
    ],
  },
  {
    id: 'inventory_staff',
    label: 'Inventory Staff',
    description: 'Catalog and stock management without sales or financial reporting access.',
    permissions: [
      'products:read',
      'products:write',
      'categories:read',
      'categories:write',
      'inventory:read',
      'inventory:adjust',
    ],
  },
  {
    id: 'purchase_staff',
    label: 'Purchase Staff',
    description: 'Supplier and purchase order workflows without administrative controls.',
    permissions: [
      'products:read',
      'categories:read',
      'suppliers:read',
      'suppliers:write',
      'purchases:read',
      'purchases:write',
    ],
  },
];

export const DESIGNATION_SUGGESTIONS = [
  'Sales Executive',
  'Cashier',
  'Inventory Assistant',
  'Store Manager',
  'Warehouse Assistant',
  'Accountant',
];

export function findMissingDependencies(selectedPermissions = []) {
  const set = new Set(selectedPermissions);
  const missing = [];
  for (const perm of selectedPermissions) {
    const deps = PERMISSION_DEPENDENCIES[perm] || [];
    for (const dep of deps) {
      if (!set.has(dep)) {
        missing.push({ permission: perm, requires: dep });
      }
    }
  }
  return missing;
}

export function detectPresetId(permissions = []) {
  const sorted = [...new Set(permissions)].sort().join('|');
  for (const preset of PERMISSION_PRESETS) {
    if ([...preset.permissions].sort().join('|') === sorted) {
      return preset.id;
    }
  }
  return 'custom';
}
