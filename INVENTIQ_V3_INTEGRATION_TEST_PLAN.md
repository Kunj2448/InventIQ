# InventIQ 3.0 — Integration & Concurrency Test Plan

**Phase:** 20  
**Branch:** `feat/inventiq-3.0-saas`  
**Status:** Executed & Passed

---

## 1. Test Environment & Isolation

- **Backend Integration & Concurrency:** Isolated local MongoDB 8.3 replica set (`mongodb://127.0.0.1:27018/inventiq_v3_test?replicaSet=rs0`), `NODE_ENV=test`, `INVENTIQ_RUNTIME_ARCHITECTURE=v3`, `EMAIL_TRANSPORT=test`.
- **Frontend Unit & Route Guard Matrix:** Vitest + React Testing Library (`jsdom`).
- **End-to-End Browser Verification:** Playwright Chromium against isolated `inventiq_v3_dev` (`127.0.0.1:27019`), frontend `http://localhost:3000`, backend `http://localhost:5000`.
- **Production Safety:** Atlas `inventiq` database and `main` (`be79c3a`) were never accessed or modified.

---

## 2. Deterministic Synthetic Fixtures

- **Platform:** 1 designated synthetic Super Admin (`owner.p20@inventiq.test`) with mandatory TOTP MFA.
- **Company A (`Alpha Electronics`):** Company Admin (`riya.p20@inventiq.test`), Staff (`products:read`), Staff (`products:read`, `pos:operate`, `sales:read_own`, `sales:manage`), Suspended Staff, Removed Staff, Category, Supplier, Product (`Pixel Pro`, ₹54,000), Sales, and InventoryLogs.
- **Company B (`Beta Retail`):** Independent Company Admin (`karan.p20@inventiq.test`), Category, Supplier, Product (`Galaxy Ultra`, ₹65,000).
- **Additional States:** Unverified Company Admin, Unonboarded Company Admin, Unconnected Staff, Suspended Company, Disabled Account.

---

## 3. Risk-Based Coverage Summary

| Risk Tier | Focus Areas | Test Suites |
|---|---|---|
| **Critical** | Auth bypass, Super Admin privilege escalation, cross-company leakage, negative stock under concurrency, suspension bypass, secret leakage | `v3.phase20.matrix-isolation.test.js`, `v3.phase19.governance.test.js`, `v3.phase13.business.test.js`, `v3.superadmin.test.js` |
| **High** | Membership permission enforcement, duplicate invoices, server-authoritative pricing, session revocation, audit immutability, write-fencing | `v3.phase20.matrix-isolation.test.js`, `v3.phase12.membership.test.js`, `v3.phase18.notifications-audit.test.js` |
| **Medium** | Notifications, filters, dashboard reconciliation, account lifecycle, responsive tablet/mobile layouts | `Phase20Integration.test.jsx`, `verify_phase20_browser.mjs` |
