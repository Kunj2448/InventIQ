# InventIQ 3.0 — Phase 18 Implementation Report
## Notifications, Audit Logs and Account Lifecycle Management

**Branch:** `feat/inventiq-3.0-saas`  
**Previous Baseline Commit:** `091beb0` (`main` untouched at `be79c3a`)  
**Implementation Status:** Complete — All automated tests, production build, dependency audits, and E2E browser checks passed.

---

## 1. Summary of Changes

### Backend
- **Centralized Notification Service (`server/src/services/notificationService.js`):** Implemented `createNotification`, `createPlatformNotification`, `createCompanyNotification`, `createPersonalNotification`, `listScopedNotifications`, `markScopedNotificationRead`, and `markAllScopedNotificationsRead` with transaction support, `dedupKey` deduplication, safe `targetPath` validation, and `requiredPermission` filtering for Staff.
- **Notification Model (`server/src/models/Notification.js`):** Added `'platform'` scope, `targetPath`, `requiredPermission`, `eventId`, and `{ scope: 1, isRead: 1, createdAt: -1 }` index.
- **Platform Notification APIs (`server/src/routes/platformRoutes.js`, `server/src/controllers/notificationController.js`):** Added `GET /api/platform/notifications`, `PUT /api/platform/notifications/read-all`, and `PUT /api/platform/notifications/:id/read` protected by `requireSuperAdmin`. Refactored `getNotifications` to delegate to `listScopedNotifications`.
- **Lifecycle Event Hooks:**
  - `server/src/controllers/onboardingController.js`: Emits sanitized `createPlatformNotification` on company creation inside the onboarding transaction.
  - `server/src/services/platformService.js`: Emits `createPlatformNotification` on `suspendCompany` and `reactivateCompany` inside transactions.
  - `server/src/services/authService.js` & `server/src/controllers/accountController.js`: Emits `createPersonalNotification` on password reset and password change.
- **Account Preferences, Sessions & Security Activity (`server/src/models/User.js`, `server/src/validators/accountValidators.js`, `server/src/controllers/accountController.js`, `server/src/routes/accountRoutes.js`):**
  - Added `notificationPreferences` to `User.personalPreferences` with `emailSecurityAlerts` locked `true`.
  - Added `GET /api/account/sessions`, `POST /api/account/sessions/:id/revoke`, `POST /api/account/sessions/revoke-others`, and `GET /api/account/security-activity`.
- **Recursive Audit Redaction (`server/src/models/PlatformAuditLog.js`, `server/src/utils/securityLogger.js`):** Extended `SENSITIVE_KEY_PATTERN` (`connectionid|resettoken|verificationtoken|csrf|sessionhash`) and wired recursive `PlatformAuditLog.sanitizeAuditValue()` into `securityLogger.js`.

### Frontend
- **Platform Notifications (`client/src/pages/platform/PlatformNotificationsPage.jsx`, `client/src/components/platform/PlatformLayout.jsx`, `client/src/routes/AppRoutes.jsx`):** Added `/platform/notifications` page and live unread badge/dropdown in `PlatformLayout`.
- **Account Settings (`client/src/pages/staff/StaffSettingsPage.jsx`, `client/src/services/authService.js`, `client/src/services/notificationService.js`):** Added Notification Preferences toggles (`Always On` security alert lock), Active Sessions list (`Revoke` + `Sign Out Other Devices`), and Personal Security Activity feed.
- **Notification Bell Cache Isolation (`client/src/components/layout/NotificationPanel.jsx`):** Clears cached notifications on `userId`, `companyId`, or `accessState` change and refreshes on `visibilitychange`.

---

## 2. Automated Verification Results

| Check | Result | Details |
|---|---|---|
| Backend Test Suite (`npm --prefix server test`) | **PASS** | **30 files, 428/428 tests passed** (includes 20 new tests in `tests/v3.phase18.notifications-audit.test.js`; updated `tests/v3.staff.test.js` line 481 to `toMatchObject` for new `notificationPreferences` defaults) |
| Frontend Test Suite (`npm --prefix client test`) | **PASS** | **25 files, 186/186 tests passed** (includes 10 new tests in `src/tests/Phase18NotificationsAccount.test.jsx`) |
| Total Automated Tests | **PASS** | **614/614 passed** (584 baseline + 30 new Phase 18 tests) |
| Production Client Build (`npm --prefix client run build`) | **PASS** | Vite 8.4.1 built cleanly in 1.08s |
| Dependency Security Audits (`npm audit --omit=dev`) | **PASS** | `0 vulnerabilities` in both `server` and `client` |

---

## 3. Interactive Browser Verification (Playwright)

Executed against isolated local V3 development stack (`mongodb://127.0.0.1:27019/inventiq_v3_dev`, `http://localhost:3000`, `http://localhost:5000`) with synthetic Super Admin, Company Admin, and Staff accounts:

- **Zero** console errors, **zero** uncaught page errors, **zero** CSP violations, **zero** HTTP 5xx responses, and **zero** horizontal overflow across `1440×900` (Desktop), `768×1024` (Tablet), and `390×844` (Mobile) in both Light and Dark themes.
- Screenshots saved in `screenshots/inventiq-3.0/phase-18/`:
  - `01-platform-notifications-desktop-light.png`
  - `02-platform-audit-logs-desktop-light.png`
  - `03-staff-unconnected-notifications-light.png`
  - `04-staff-settings-preferences-sessions-light.png`
  - `05-company-admin-notifications-light.png`
  - `06-company-admin-activity-logs-light.png`
  - `07-staff-settings-dark-desktop.png`
  - `08-platform-notifications-tablet.png`
  - `09-staff-settings-mobile-dark.png`

---

## 4. Production Isolation & Constraints Preserved

- `main` branch remains untouched at `be79c3a`.
- Live Render deployment and production Atlas `inventiq` database were not accessed or modified.
- No paid services, destructive account deletion, or company ownership transfer were introduced.
