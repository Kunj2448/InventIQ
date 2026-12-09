# InventIQ 3.0 — Permission Management & Dependency Rules

## 1. Permission Vocabulary (`server/src/utils/permissions.js`)
The backend `PERMISSION_VOCABULARY` remains the single source of truth. Company-admin-only keys (`staff:manage`, `requests:manage`, `settings:manage`) are excluded from `STAFF_ASSIGNABLE_PERMISSIONS` and cannot be assigned to Staff via permission editing.

## 2. Permission Groups & Sensitivity
- **Products & Inventory:** `products:read`, `products:write`, `products:export` (sensitive), `categories:read`, `categories:write`, `inventory:read`, `inventory:adjust` (sensitive).
- **Sales & POS:** `pos:operate`, `sales:read_own`, `sales:read_all` (sensitive), `sales:manage` (sensitive).
- **Purchases & Suppliers:** `suppliers:read`, `suppliers:write`, `purchases:read` (sensitive), `purchases:write` (sensitive).
- **Reports & Audit:** `reports:read` (sensitive), `reports:export` (sensitive), `activity_logs:read`.

## 3. Permission Presets
| Preset ID | Display Name | Included Permissions |
| :--- | :--- | :--- |
| `basic_staff` | Basic Staff | `products:read`, `categories:read`, `pos:operate`, `sales:read_own` |
| `sales_staff` | Sales Staff | `products:read`, `categories:read`, `pos:operate`, `sales:read_own`, `sales:read_all`, `sales:manage` |
| `inventory_staff` | Inventory Staff | `products:read`, `products:write`, `categories:read`, `categories:write`, `inventory:read`, `inventory:adjust` |
| `purchase_staff` | Purchase Staff | `products:read`, `categories:read`, `suppliers:read`, `suppliers:write`, `purchases:read`, `purchases:write` |
| `custom` | Custom | Any dependency-valid subset of `STAFF_ASSIGNABLE_PERMISSIONS` |

## 4. Dependency Validation Rules (`PERMISSION_DEPENDENCIES`)
- `products:write`, `products:export` -> require `products:read`
- `categories:write` -> require `categories:read`
- `suppliers:write` -> require `suppliers:read`
- `pos:operate` -> require `products:read`, `categories:read`
- `sales:manage` -> require `sales:read_all`
- `purchases:write` -> require `purchases:read`, `suppliers:read`, `products:read`
- `inventory:adjust` -> require `inventory:read`, `products:read`
- `reports:export` -> require `reports:read`

Inconsistent permission sets are rejected by `validateStaffPermissions` with `400 PERMISSION_DEPENDENCY_ERROR`. Permissions assigned in Phase 12 do **not** bypass Phase 11 legacy business route restrictions (`403 MULTI_TENANT_LEGACY_BLOCKED`).
