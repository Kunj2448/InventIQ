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

const DEFAULT_STAFF_PERMISSIONS = Object.freeze([
  'products:read',
  'categories:read',
  'pos:operate',
  'sales:read_own',
]);

function validatePermissionsList(permissions = []) {
  if (!Array.isArray(permissions)) {
    throw new Error('Permissions must be an array of strings.');
  }
  const normalized = [];
  for (const perm of permissions) {
    const key = String(perm || '').trim();
    if (!key || !PERMISSION_SET.has(key)) {
      throw new Error(`Invalid or disallowed membership permission: "${perm}"`);
    }
    if (!normalized.includes(key)) {
      normalized.push(key);
    }
  }
  return normalized;
}

module.exports = {
  PERMISSION_VOCABULARY,
  PERMISSION_SET,
  DEFAULT_STAFF_PERMISSIONS,
  validatePermissionsList,
};
