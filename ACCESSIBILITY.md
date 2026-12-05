# InventIQ 2.0 — Accessibility & Keyboard Operations Guide

## 1. Landmarks, Skip Navigation & Reduced Motion
- `DashboardLayout.jsx` renders a keyboard-accessible `Skip to main content` link targeting `<main id="main-content">`, alongside `<header>`, `<aside aria-label="Primary sidebar navigation">`, and `<nav>` landmarks.
- `client/src/index.css` honors `@media (prefers-reduced-motion: reduce)` by clamping transition/animation durations and scroll behavior.

## 2. Focus Management & Keyboard Controls
- **`useFocusTrap.js`:** Fixed inline `onClose` re-render dependency so parent state updates inside open dialogs/drawers never steal focus back to the first focusable element or lose the trigger reference.
- **`DropdownMenu` (`Dialog.jsx`) & `ProfileMenu.jsx`:** Focus first enabled `[role="menuitem"]` on open, support `ArrowDown`/`ArrowUp` cycling, and restore focus to the trigger button on `Escape`.
- **`NotificationPanel.jsx`:** Restores focus to the bell trigger button on `Escape`.
- **`MetricCard.jsx`:** Pairs growth percentage badges with directional arrow icons (`ArrowUpRight` / `ArrowDownRight`) so trends are never communicated by color alone.

## 3. Keyboard-First POS Terminal (`/pos`)
- `F2` or `/` (when focus is not inside a text input): Focus product search input.
- `F4`: Focus barcode scanner input.
- `Ctrl+Enter` / `Cmd+Enter`: Open Checkout Confirmation dialog when cart is non-empty.
- `Escape`: Closes open dialogs/receipt preview and returns focus to the product search input.

## 4. Limitations
- Live Chrome verification confirmed skip navigation, keyboard POS shortcuts (`F2`, `F4`, `Control+Enter`, `Escape`), dark/light contrast, and `360px` mobile layout; automated `axe-core` CLI scanning was not run.
