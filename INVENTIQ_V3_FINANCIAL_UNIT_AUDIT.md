# InventIQ 3.0 — Financial Unit & Invoice Format Audit (Phase 21)

## 1. Executive Summary

Investigation of the Phase 20 screenshots (`₹54,00,000` smartphone prices and `INV-2026--01001` double-hyphen invoice numbers) confirmed **two distinct causes**:
1. **₹54,00,000 Smartphone Prices**: **Synthetic fixture bug** in `verify_phase20_browser.mjs`, which passed `5400000` (thinking paise) to `POST /api/products` instead of `54000` (rupees). The application itself stores rupees rounded via paise-backed arithmetic. **No global `/100` bug exists in InventIQ.**
2. **`INV-2026--01001` Double-Hyphen Invoice Numbers**: **Application formatting defect** where `onboardingValidators.js` defaulted `invoicePrefix` to `'INV-2026-'` (trailing hyphen) while `saleService.js` and `purchaseService.js` concatenated `${prefix}-${seq}`.

## 2. Authoritative Monetary Unit Pipeline

| Boundary | Unit | Details |
| :--- | :--- | :--- |
| Product / Sale / Purchase UI Forms | **Rupees** | User enters `40500` (`₹40,500`) and `54000` (`₹54,000`). |
| API Request Payloads & Validators | **Rupees** | Validated as finite non-negative numbers. |
| `server/src/utils/money.js` | **Integer Paise internally -> Rupees out** | `toPaise(54000) === 5400000`, `fromPaise(5400000) === 54000`; `calculateSaleFinancials`, `multiplyMoney`, `sumMoney`, `roundMoney` eliminate IEEE-754 floating-point drift. |
| MongoDB (`Product`, `Sale`, `Purchase`) | **Rupees** | Stored rounded to 2 decimal places (`40500`, `54000`, `108000`). |
| Dashboard, Reports & CSV Exports | **Rupees** | Aggregated and exported directly in rupees. |
| `client/src/utils/money.js` | **Rupees -> Formatted `en-IN` string** | `formatCurrency(108000)` -> `₹1,08,000.00`; `formatCompactCurrency(108000)` -> `₹1.08L`. |

## 3. Fixes Applied

- **`server/src/services/saleService.js` & `server/src/services/purchaseService.js`**: Normalized `invoicePrefix` / `purchasePrefix` using `.replace(/-+$/, '')` before appending `-${seq}` so new invoices format cleanly as `INV-2026-01001` and `PO-2026-00001`. Historical invoice records are **not** rewritten.
- **Realistic Indian Retail Verification Dataset**: Re-seeded and verified `Pixel Phone Pro` (`purchasePrice: 40500`, `sellingPrice: 54000`, `stockQuantity: 10`, `2` units sold -> `₹1,08,000.00` net sales, `₹27,000.00` gross profit, `25.0%` margin, `₹3,24,000.00` remaining stock cost, `₹4,32,000.00` remaining stock retail value, invoice `INV-2026-01001`).

## 4. Regression Coverage

- Added 20 backend tests in `server/tests/v3.phase21.financial-invoice.test.js` covering `toPaise`/`fromPaise`, `calculateSaleFinancials`, `calculateGrossMarginPct`, full API/CSV reconciliation, and trailing-hyphen prefix normalization (`20/20` passing).
