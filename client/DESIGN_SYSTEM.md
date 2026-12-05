# InventIQ Design System

## 1. Visual Identity & Principles
InventIQ is a daily-use internal operations and financial analytics workspace for retail, electronics, and mobile accessory stores.
- **Clarity over decoration:** Restrained neutral surfaces, purposeful indigo primary actions, semantic status colors, and tabular numerals (`tabular-nums`) for INR figures.
- **Single source of truth:** All colors, radii, shadows, and typography live in [src/index.css](file:///c:/Users/Kunj%20Vaghani/OneDrive/Desktop/InventIQ/client/src/index.css) via CSS custom properties and Tailwind CSS v4 `@theme inline`.

## 2. Color Tokens (Light & Dark)
| Token | Light | Dark | Usage |
| :--- | :--- | :--- | :--- |
| `--iq-background` | `#F8FAFC` | `#0B1120` | App canvas |
| `--iq-surface` | `#FFFFFF` | `#111827` | Cards, tables, dialogs |
| `--iq-foreground` | `#0F172A` | `#F1F5F9` | Primary text |
| `--iq-muted-foreground` | `#64748B` | `#94A3B8` | Secondary labels & captions |
| `--iq-primary` | `#4F46E5` | `#818CF8` | Primary CTAs & active ring |
| `--iq-border` | `#E2E8F0` | `#263244` | Subtle 1px surface borders |
| `--iq-success` | `#15803D` | `#4ADE80` | Completed, Paid, In Stock |
| `--iq-warning` | `#B45309` | `#FBBF24` | Pending, Low Stock, Unavailable notices |
| `--iq-destructive` | `#DC2626` | `#F87171` | Errors, Cancelled, Out of Stock |
| `--iq-info` | `#2563EB` | `#60A5FA` | Partial payments, informational alerts |

## 3. Typography, Spacing & Elevation
- **Font:** Locally bundled `Inter Variable` (`@fontsource-variable/inter`) with system-UI fallback.
- **Scale:** Page title `28–32px`, Section title `20–24px`, Card title `15–16px`, Body `14px`, Secondary `13px`, Caption `12px`. Always apply `.tabular-nums` on prices, stock counts, and table numbers.
- **Radius:** `sm: 6px` (buttons/badges/inputs), `md: 8px` (cards/alerts), `lg: 12px` (dialogs), `xl: 16px` (sparingly).
- **Reduced Motion:** `prefers-reduced-motion: reduce` disables transitions/animations globally.

## 4. Theme Architecture
- Managed by [ThemeContext.jsx](file:///c:/Users/Kunj%20Vaghani/OneDrive/Desktop/InventIQ/client/src/context/ThemeContext.jsx) (`light` default, `dark`, `system`), persisted in `localStorage` (`inventiq-theme`), with a pre-paint script in `index.html` to prevent flash.

## 5. Core Components & Usage Rules
- **Buttons (`ui/Button.jsx`):** Variants `primary`, `secondary`, `outline`, `ghost`, `destructive`, `link`; sizes `sm`, `md`, `lg`, `icon`. Never use multiple competing primary CTAs in the same section.
- **Forms (`ui/Input.jsx`, `ui/FormControls.jsx`):** Always provide `label` (auto-linked via `useId()`), `error` (`role="alert"`, `aria-invalid`), and `helperText`.
- **Status (`ui/StatusBadge.jsx`):** Use `StatusBadge` for domain statuses (`active`, `archived`, `completed`, `cancelled`, `paid`, `pending`, `partial`, `in_stock`, `low_stock`, `out_of_stock`)—never rely on color alone.
- **Overlays (`ui/Dialog.jsx`, `common/ConfirmDialog.jsx`):** Built-in `role="dialog"`, `aria-modal="true"`, Escape-to-close, focus trap, scroll lock, and focus restoration.
- **Feedback (`context/ToastContext.jsx`, `ui/InlineAlert.jsx`, `common/EmptyState.jsx`, `common/ErrorCard.jsx`, `ui/Skeleton.jsx`):** Use `InlineAlert` for form validation and `useToast()` for transient confirmations.
- **Charts (`lib/chartTheme.js`):** Always use `CHART_COLORS`, `CHART_AXIS_PROPS`, `CHART_GRID_PROPS`, and `CHART_TOOLTIP_STYLE` with Recharts.

## 6. Do / Do-Not Rules
- **Do:** Use semantic Tailwind utilities (`bg-surface`, `text-foreground`, `border-border`, `bg-primary`).
- **Do Not:** Hardcode hex colors in components, use emoji icons in production UI, or construct dynamic Tailwind class strings (`bg-${color}-500`).

