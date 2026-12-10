# InventIQ 3.0 — Financial Reconciliation Report (Phase 13)

## 1. Integer-Paise Precision & Accounting Rules
- All monetary values use integer-paise arithmetic (`server/src/utils/money.js`: `roundMoney`, `multiplyMoney`, `sumMoney`, `calculateSaleFinancials`).
- Currency: `INR` (`₹`).
- Historical unverified partial purchase payments and missing historical cost snapshots (`costStatus: 'unavailable'`) remain explicitly surfaced and never fabricated.
- Cancelled sales and cancelled purchases are excluded from revenue, expenditure, COGS, and gross profit aggregations.

## 2. Deterministic Multi-Company Browser & API Reconciliation
Verified in both `server/tests/v3.phase13.business.test.js` (Test 73) and the live Playwright browser run (`Alpha Electronics` vs `Beta Retail Hub`):

| Metric | Formula | Observed Value (`Alpha Electronics`) | Isolated from `Beta Retail Hub`? |
|---|---|---|---|
| Opening Stock | 20 pcs @ ₹500 cost / ₹800 sell | 20 pcs | Yes |
| Purchase Order | +5 pcs @ ₹500 | ₹2,500.00 | Yes |
| Sale Invoice | 4 pcs @ ₹800 − ₹200 discount | Gross ₹3,200.00, Net ₹3,000.00 | Yes |
| COGS | 4 pcs × ₹500 | ₹2,000.00 | Yes |
| Gross Profit | ₹3,000.00 − ₹2,000.00 | ₹1,000.00 (33.33%) | Yes |
| Remaining Stock | 20 + 5 − 4 | 21 pcs | Yes |
| Inventory Cost Value | 21 × ₹500 | ₹10,500.00 | Yes |
| Inventory Retail Value | 21 × ₹800 | ₹16,800.00 | Yes |

All four reporting surfaces (Dashboard Summary, Profit Report, Inventory Report, and Sales/Purchase Summaries) reconcile to the exact rupee/paise without cross-company bleed.
