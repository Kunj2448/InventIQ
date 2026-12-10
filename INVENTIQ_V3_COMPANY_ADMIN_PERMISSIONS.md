# InventIQ 3.0 — Company Admin Permissions & Team Governance

## 1. Sidebar & Module Access

| Group | Item | Route | Backend Permission / Role |
| --- | --- | --- | --- |
| Overview | Dashboard | `/dashboard` | `sales:read_own \| sales:read_all \| products:read \| reports:read` |
| Inventory | Products | `/products` | `products:read` |
| Inventory | Categories | `/categories` | `categories:read \| categories:write` |
| Inventory | Stock Movements | `/inventory/ledger` | `inventory:read` |
| Transactions | Point of Sale | `/pos` | `pos:operate` |
| Transactions | Sales | `/sales` | `sales:read_own \| sales:read_all` |
| Transactions | Purchases | `/purchases` | `purchases:read \| purchases:write` |
| Business | Suppliers | `/suppliers` | `suppliers:read \| suppliers:write` |
| Business | Reports | `/reports` | `reports:read` |
| Team Management | Employees | `/company/employees` | `company_admin` / `staff:manage` |
| Team Management | Connection Requests | `/company/requests` | `company_admin` / `staff:manage` |
| Team Management | Company Connection ID | `/company/connection-id` | `company_admin` / `staff:manage` |
| Monitoring | Notifications | `/notifications` | `products:read \| sales:read_own \| sales:read_all` |
| Monitoring | Activity Logs | `/activity-logs` | `activity_logs:read` |
| Configuration | Company Settings | `/settings` | `settings:manage` |
| Account | My Profile & Security | `/account/profile` | Authenticated workspace user |

## 2. Team & Connection ID Governance

- **Digest-Only Connection IDs:** Secret Company Connection IDs are hashed with SHA-256 (`CompanyInvite`); plaintext secrets are shown once upon generation/rotation and never stored or logged.
- **Approval Gate:** Staff requests require explicit Company Admin approval (`POST /api/company/connection-requests/:id/approve`) using atomic transactions and single-active-company enforcement.
- **Membership Isolation:** Suspending or removing a Staff membership revokes company workspace sessions while preserving the user's global InventIQ account (`User.accountStatus` remains `active`).
