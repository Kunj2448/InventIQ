/**
 * Centralized permission vocabulary for InventIQ 3.0 Company Memberships.
 * Unknown permissions and platform-level permissions are strictly denied.
 */
const PERMISSION_VOCABULARY = Object.freeze([
  'products:read',
  'products:write',
  'products:export',
  'categories:read',
  'categories:write',
  'suppliers:read',
  'suppliers:write',
  'pos:operate',
  'sales:read_own',
  'sales:read_all',
  'sales:manage',
  'purchases:read',
  'purchases:write',
  'inventory:read',
  'inventory:adjust',
  'reports:read',
  'reports:export',
  'staff:manage',
  'requests:manage',
  'settings:manage',
  'activity_logs:read',
]);

const PERMISSION_SET = new Set(PERMISSION_VOCABULARY);

// Privileged company-administration permissions that cannot be assigned to Staff via ordinary permission editing.
const COMPANY_ADMIN_ONLY_PERMISSIONS = Object.freeze([
  'staff:manage',
  'requests:manage',
  'settings:manage',
]);

const COMPANY_ADMIN_ONLY_SET = new Set(COMPANY_ADMIN_ONLY_PERMISSIONS);

const STAFF_ASSIGNABLE_PERMISSIONS = Object.freeze(
  PERMISSION_VOCABULARY.filter((perm) => !COMPANY_ADMIN_ONLY_SET.has(perm))
);

const STAFF_ASSIGNABLE_SET = new Set(STAFF_ASSIGNABLE_PERMISSIONS);

const DEFAULT_STAFF_PERMISSIONS = Object.freeze([
  'products:read',
  'categories:read',
  'pos:operate',
  'sales:read_own',
]);

/**
 * Explicit permission dependency map.
 * If a permission is assigned, all of its prerequisites must also be assigned.
 */
const PERMISSION_DEPENDENCIES = Object.freeze({
  'products:write': ['products:read'],
  'products:export': ['products:read'],
  'categories:write': ['categories:read'],
  'suppliers:write': ['suppliers:read'],
  'pos:operate': ['products:read', 'categories:read'],
  'sales:manage': ['sales:read_all'],
  'purchases:write': ['purchases:read', 'suppliers:read', 'products:read'],
  'inventory:adjust': ['inventory:read', 'products:read'],
  'reports:export': ['reports:read'],
});

const PERMISSION_PRESETS = Object.freeze({
  basic_staff: Object.freeze([...DEFAULT_STAFF_PERMISSIONS]),
  sales_staff: Object.freeze([
    'products:read',
    'categories:read',
    'pos:operate',
    'sales:read_own',
    'sales:read_all',
    'sales:manage',
  ]),
  inventory_staff: Object.freeze([
    'products:read',
    'products:write',
    'categories:read',
    'categories:write',
    'inventory:read',
    'inventory:adjust',
  ]),
  purchase_staff: Object.freeze([
    'products:read',
    'categories:read',
    'suppliers:read',
    'suppliers:write',
    'purchases:read',
    'purchases:write',
  ]),
});

function validatePermissionsList(permissions = []) {
  if (!Array.isArray(permissions)) {
    throw new Error('Permissions must be an array of strings.');
  }
  const normalized = [];
  for (const perm of permissions) {
    if (typeof perm !== 'string') {
      throw new Error('Invalid or disallowed membership permission.');
    }
    const key = perm.trim();
    if (!key || !PERMISSION_SET.has(key)) {
      throw new Error(`Invalid or disallowed membership permission: "${perm}"`);
    }
    if (!normalized.includes(key)) {
      normalized.push(key);
    }
  }
  return normalized;
}

function validateStaffPermissions(permissions = []) {
  const normalized = validatePermissionsList(permissions);
  for (const key of normalized) {
    if (COMPANY_ADMIN_ONLY_SET.has(key) || !STAFF_ASSIGNABLE_SET.has(key)) {
      throw new Error(`Administrative permission '${key}' cannot be assigned to Staff.`);
    }
  }

  const assignedSet = new Set(normalized);
  const missingDependencies = [];
  for (const key of normalized) {
    const required = PERMISSION_DEPENDENCIES[key] || [];
    for (const dep of required) {
      if (!assignedSet.has(dep)) {
        missingDependencies.push({ permission: key, requires: dep });
      }
    }
  }

  if (missingDependencies.length > 0) {
    const details = missingDependencies
      .map((d) => `'${d.permission}' requires '${d.requires}'`)
      .join('; ');
    const err = new Error(`Permission dependency validation failed: ${details}.`);
    err.code = 'PERMISSION_DEPENDENCY_ERROR';
    err.statusCode = 400;
    err.missingDependencies = missingDependencies;
    throw err;
  }

  return normalized;
}

module.exports = {
  PERMISSION_VOCABULARY,
  PERMISSION_SET,
  COMPANY_ADMIN_ONLY_PERMISSIONS,
  STAFF_ASSIGNABLE_PERMISSIONS,
  STAFF_ASSIGNABLE_SET,
  DEFAULT_STAFF_PERMISSIONS,
  PERMISSION_DEPENDENCIES,
  PERMISSION_PRESETS,
  validatePermissionsList,
  validateStaffPermissions,
};
