# InventIQ Architecture

## Multi-Tenant Model
InventIQ 3.0 uses a shared-database multi-tenant architecture backed by MongoDB:
- **Global Identity (`User`):** Stores authentication credentials, `platformRole` (`super_admin` | `user`), `accountType` (`company_admin` | `staff` | `null`), and hashed password recovery codes.
- **Tenant Workspace (`Company`):** Represents an independent business with its own `publicCompanyId`, status (`active` | `suspended`), and settings.
- **Employment & Authorization (`Membership`):** Links a `User` to a `Company` with `companyRole` (`company_admin` | `staff`), `employeeId`, status, and granular permission arrays.
- **Server-Derived Context:** Operational endpoints derive `companyId` exclusively from verified `Membership` and `Company` state on the server (`req.authContext`), ignoring client-supplied tenant identifiers.

## Financial & Inventory Engine
- **Monetary Arithmetic (`server/src/utils/money.js`):** Calculations run in integer paise (`toPaise`, `fromPaise`, `roundMoney`, `sumMoney`, `calculateSaleFinancials`) to avoid floating-point drift.
- **ACID Transactions (`server/src/utils/transaction.js`):** Sales, purchases, payments, stock adjustments, and company onboarding execute inside MongoDB replica-set transactions with `snapshot` read concern and `majority` write concern.
- **Append-Only Ledgers:** `InventoryLog`, `ActivityLog`, `MembershipHistory`, and `PlatformAuditLog` reject updates and deletes at the Mongoose schema level.
