# InventIQ 3.0 — Notification Architecture

**Phase:** 18  
**Branch:** `feat/inventiq-3.0-saas`  
**Status:** Implemented & Verified

---

## 1. Centralized Notification Service

All Phase 18 platform, company, and personal notifications are routed through `server/src/services/notificationService.js`, replacing ad-hoc model creation across controllers.

### Core Functions

- `createNotification(payload, { session })`: Central transactional creator with priority normalization (`low`, `medium`, `high`, `critical`), safe internal `targetPath` validation (must start with `/`), optional `dedupKey` deduplication (unread duplicate prevention), and `eventId` tracking.
- `createPlatformNotification(...)`: Creates `scope: 'platform'` notifications visible exclusively to MFA-verified Super Admin sessions.
- `createCompanyNotification(...)`: Creates `scope: 'company'` notifications scoped strictly to `companyId`, optionally gated by `requiredPermission` (e.g., `products:read`, `inventory:read`, `employees:read`).
- `createPersonalNotification(...)`: Creates `scope: 'account'` or `scope: 'membership'` notifications scoped strictly to `recipientUserId`.
- `listScopedNotifications(...)`: Unified pagination (`page`, `limit`), read-state (`all`, `unread`, `read`), and category filtering, enforcing `requiredPermission` filtering for connected Staff members.
- `markScopedNotificationRead(...)` / `markAllScopedNotificationsRead(...)`: Enforces scope + recipient/tenant ownership on every mutation (returns `404` on cross-tenant or cross-user IDOR attempts).

---

## 2. Schema & Indexing (`server/src/models/Notification.js`)

| Field | Purpose |
|---|---|
| `scope` | `'platform' \| 'company' \| 'account' \| 'membership'` |
| `companyId` | Tenant boundary for company-scoped notifications |
| `recipientUserId` | User boundary for personal/membership notifications |
| `category` | Notification domain (`account_security`, `company_connection`, `staff_management`, `inventory`, `sales`, `purchases`, `workspace_management`, `platform_announcements`) |
| `priority` | `'low' \| 'medium' \| 'high' \| 'critical'` |
| `targetPath` | Safe internal navigation path (never external URLs) |
| `requiredPermission` | Optional permission key checked for connected Staff |
| `dedupKey` | Prevents duplicate unread notifications on retries |
| `eventId` | Correlates notifications with originating audit/activity events |

Indexes include `{ scope: 1, isRead: 1, createdAt: -1 }` alongside existing tenant and recipient indexes.

---

## 3. API Endpoints

### Platform Notifications (`/api/platform/notifications`)
Protected by `requireSuperAdmin` (MFA-verified Super Admin only):
- `GET /api/platform/notifications` — Paginated list + unread count.
- `PUT /api/platform/notifications/read-all` — Mark all platform notifications read.
- `PUT /api/platform/notifications/:id/read` — Mark single platform notification read.

### Workspace & Personal Notifications (`/api/notifications`)
- Connected `COMPANY_READY` / `STAFF_READY`: Company operational notifications filtered by `requiredPermission` for Staff.
- Unconnected / Pending / Suspended / Removed Staff (`ACCOUNT_VERIFIED`, `COMPANY_CONNECTION_REQUIRED`, `CONNECTION_PENDING`, `MEMBERSHIP_SUSPENDED`, `MEMBERSHIP_REMOVED`): Personal `account` and `membership` notifications scoped strictly to `req.user._id`.

---

## 4. Frontend Integration

- `client/src/components/platform/PlatformLayout.jsx`: Live unread badge and dropdown preview wired to `/api/platform/notifications`.
- `client/src/pages/platform/PlatformNotificationsPage.jsx`: Dedicated `/platform/notifications` inbox with All/Unread/Read filters, Mark Read, and Mark All Read.
- `client/src/components/layout/NotificationPanel.jsx`: Clears cached notifications whenever `userId`, `companyId`, or `accessState` changes, and refreshes on `visibilitychange` to prevent stale cross-account/cross-tenant display.
