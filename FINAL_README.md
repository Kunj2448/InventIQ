# InventIQ — Smart Enterprise Inventory & POS Management System
### Full-Stack Web Development & Modern Node.js Architecture Documentation

[![Node.js Version](https://img.shields.io/badge/node-v22.x-green.svg)](https://nodejs.org)
[![Express Version](https://img.shields.io/badge/express-v5.2.1-lightgrey.svg)](https://expressjs.com)
[![React Version](https://img.shields.io/badge/react-v19.2.8-blue.svg)](https://react.dev)
[![Vite Version](https://img.shields.io/badge/vite-v8.2.0-purple.svg)](https://vitejs.dev)
[![TailwindCSS](https://img.shields.io/badge/tailwindcss-v4.3.3-38bdf8.svg)](https://tailwindcss.com)
[![License: ISC](https://img.shields.io/badge/License-ISC-yellow.svg)](https://opensource.org/licenses/ISC)

> **InventIQ** is an enterprise-grade, full-stack Smart Inventory and Point-of-Sale (POS) management platform designed for modern retail and wholesale businesses. It features strict separation of concerns between executive administration and sales floor staff, real-time inventory deduction, financial analytics, supplier procurement lifecycles, and a clean, high-performance user interface.
>
> 💡 *Note: For the specialized Database Management System (DBMS) & MongoDB deep dive, refer to [FINAL_README_DBMS.md](file:///c:/Users/Kunj%20Vaghani/OneDrive/Desktop/InventIQ/FINAL_README_DBMS.md).*

---

## Table of Contents

1. [Executive Summary & Business Context](#1-executive-summary--business-context)
2. [Live Running System Metrics](#2-live-running-system-metrics)
3. [Full-Stack Architecture & Data Flow](#3-full-stack-architecture--data-flow)
4. [Technology Stack](#4-technology-stack)
5. [Key System Features & Operational Workflows](#5-key-system-features--operational-workflows)
   - [Authentication & Role-Based Access Control (RBAC)](#51-authentication--role-based-access-control-rbac)
   - [Executive Dashboard & Live KPI Telemetry](#52-executive-dashboard--live-kpi-telemetry)
   - [Catalog & Inventory Management](#53-catalog--inventory-management)
   - [Point of Sale (POS) Billing & Auto-Deduction Engine](#54-point-of-sale-pos-billing--auto-deduction-engine)
   - [Procurement & Purchase Order Workflow](#55-procurement--purchase-order-workflow)
   - [Supplier Directory & Relationship Management](#56-supplier-directory--relationship-management)
   - [Staff & Employee Management](#57-staff--employee-management)
   - [Immutable Audit Trail & Activity Logs](#58-immutable-audit-trail--activity-logs)
   - [Notification Center & Threshold Alerts](#59-notification-center--threshold-alerts)
   - [Financial Intelligence & Multi-Dimension Reporting](#510-financial-intelligence--multi-dimension-reporting)
   - [Global Settings & Localization Engine](#511-global-settings--localization-engine)
6. [Frontend Engineering & UI/UX Design System](#6-frontend-engineering--uiux-design-system)
7. [Backend Architecture & Middleware Pipeline](#7-backend-architecture--middleware-pipeline)
8. [Comprehensive REST API Reference](#8-comprehensive-rest-api-reference)
9. [Installation, Environment & Execution Guide](#9-installation-environment--execution-guide)
10. [Default Demo Credentials](#10-default-demo-credentials)

---

## 1. Executive Summary & Business Context

InventIQ solves the operational bottlenecks of growing retail enterprises: inaccurate stock counts, manual billing delays, fragmented vendor purchases, and lack of real-time profitability visibility.

### Localized Business Deployment
The application comes pre-configured and live-seeded with realistic production data for **Shree Electronics & Mobile Accessories**, an Indian electronics retail enterprise based in Surat, Gujarat:

- **Entity Name**: Shree Electronics & Mobile Accessories
- **Owner**: Kunj Vaghani
- **Official Address**: G-12, Titanium City Center, Ring Road, Surat, Gujarat 395002, India
- **GSTIN**: `24ABCDE1234F1Z5`
- **Currency**: Indian Rupee (`INR`, `₹`)
- **Timezone**: `Asia/Kolkata` (IST)
- **Invoice Formatting**: `INV-2026-XXXX` | **Purchase PO**: `PUR-2026-XXXX`

---

## 2. Live Running System Metrics

The metrics below are queried in real time directly from the live running database instance:

| Metric Indicator | Live Value | Description |
| :--- | :--- | :--- |
| **Total Sales Transactions** | `30 Orders` | Verified POS customer checkout records |
| **Total Procurement Purchases** | `15 POs` | Supplier stock restocking orders |
| **Active Catalog SKUs** | `15 Products` | Brand items across BoAt, Mi, Realme, SanDisk, OnePlus, etc. |
| **Product Categories** | `5 Categories` | Chargers, TWS, Neckbands, Smartwatches, Storage |
| **Supplier Network** | `5 Vendors` | Verified electronics suppliers across Gujarat & India |
| **Staff Accounts** | `3 Members` | 1 Super Administrator + 2 POS Sales Associates |
| **Total Gross Revenue** | **₹78,940** | Generated from 60 retail units sold |
| **Cost of Goods Sold (COGS)** | **₹50,840** | Wholesale procurement acquisition cost |
| **Gross Operating Profit** | **₹28,100** | `Total Revenue - Total COGS` |
| **Gross Profit Margin** | **35.60%** | Realized profitability margin |
| **Total Inventory Value (Cost)** | **₹2,37,970** | Stored capital in warehouse stock |
| **Total Inventory Value (Retail)** | **₹3,71,902** | Expected revenue value of current warehouse stock |
| **Average Order Value (AOV)** | **₹2,631.33** | Average basket spend per customer checkout |
| **Low Stock Warning Items** | `1 Product` | Stock levels currently below reorder threshold (`<= 5 pcs`) |
| **Out-of-Stock Critical Items** | `1 Product` | Zero-balance warehouse inventory items |

---

## 3. Full-Stack Architecture & Data Flow

InventIQ is built as a decoupled, single-page application (SPA) client communicating with a RESTful Node.js API over secure HTTP/JSON:

```mermaid
flowchart TB
    subgraph ClientLayer ["Client Layer (React 19 + Vite 8)"]
        UI["Tailwind CSS v4 + Lucide UI"]
        Router["React Router v7 (Protected Routes)"]
        AuthCtx["AuthContext (JWT State & LocalStorage)"]
        AxiosInst["Axios API Client (Bearer Token Interceptor)"]
    end

    subgraph APIGateway ["Node.js / Express 5 API Server (Port 5000)"]
        CORS["CORS Middleware (Whitelist 3000, 5173)"]
        Logger["HTTP Request Logger Middleware"]
        AuthMiddleware["JWT Authentication & RBAC Guard"]
        RouterHub["Express Central Router (/api)"]
        Controllers["13 Modular Business Controllers"]
        ErrorHandler["Global Async Error Handler"]
    end

    subgraph DataPersistence ["Persistence Layer"]
        Mongoose["Mongoose ODM v9"]
        Atlas["MongoDB Atlas Cloud Cluster"]
        LocalDB["Local MongoDB Instance (127.0.0.1:27017/inventiq)"]
    end

    UI --> Router
    Router --> AuthCtx
    AuthCtx --> AxiosInst
    AxiosInst -- "HTTP / REST (JSON + Bearer JWT)" --> CORS
    CORS --> Logger --> AuthMiddleware --> RouterHub
    RouterHub --> Controllers
    Controllers --> Mongoose
    Mongoose -- "Fail-Safe Primary" --> Atlas
    Mongoose -- "Auto Fallback" --> LocalDB
    Controllers -. "Errors Caught" .-> ErrorHandler
    ErrorHandler -- "Standardized JSON Payload" --> AxiosInst
```

---

## 4. Technology Stack

### Frontend Architecture
- **React.js 19**: Modern declarative UI library using functional components and hooks (`useMemo`, `useCallback`, `useContext`).
- **Vite 8**: Ultra-fast module bundler with Hot Module Replacement (HMR) and optimized Rolldown production chunking.
- **Tailwind CSS v4 & PostCSS 8**: Zero-runtime utility CSS engine with customized monochrome design tokens.
- **React Router DOM v7**: Client-side declarative routing with nested layout routes and RBAC navigation guards.
- **Recharts v3**: High-performance SVG data visualizations for sales trends, volume distributions, and margin curves.
- **Lucide Icons & React Icons**: Modern iconography for intuitive visual cues.
- **Axios v1.19**: Promise-based HTTP client equipped with automated request authorization headers and unified error interception.

### Backend Architecture
- **Node.js v22 (LTS)**: High-performance asynchronous V8 runtime environment.
- **Express.js v5.2**: Web application framework utilizing native promise handling and layered routing architectures.
- **Mongoose v9.9**: Enterprise Object Data Modeling (ODM) library for schema validation, indexing, and aggregation pipelines.
- **JSONWebToken (JWT) v9.0**: Cryptographically signed stateless bearer tokens with configurable 7-day expiration.
- **Bcrypt.js v3.0**: One-way adaptive hashing with 10 salt rounds for secure credential storage.
- **Dotenv & Dotenvx**: Multi-environment variable configuration management.
- **CORS v2.8**: Configurable Cross-Origin Resource Sharing policy supporting client origin handshakes.

---

## 5. Key System Features & Operational Workflows

### 5.1. Authentication & Role-Based Access Control (RBAC)
InventIQ strictly segregates responsibilities across two operational roles:
1. **Admin**: Executive access with full CRUD privileges across Products, Categories, Suppliers, Purchases, Staff Accounts, Settings, Audit Activity Logs, and Financial Reports.
2. **Staff**: Restricted access focused on day-to-day operations: Point-of-Sale (POS) customer sales creation, viewing catalog inventory, searching items, and checking active stock status.

```mermaid
stateDiagram-v2
    [*] --> LoginPage: User visits /login
    LoginPage --> AuthController: POST /api/auth/login { email, password }
    AuthController --> PasswordCheck: Compare hash with bcrypt.compare()
    PasswordCheck --> TokenIssued: Valid Credentials
    PasswordCheck --> LoginPage: 401 Unauthorized
    TokenIssued --> ClientStorage: Store JWT in localStorage
    ClientStorage --> RoleCheck: AuthContext inspects user.role
    RoleCheck --> AdminPortal: role === 'admin' (All Routes Unlocked)
    RoleCheck --> StaffPortal: role === 'staff' (Reports & Settings Guarded)
```

### 5.2. Executive Dashboard & Live KPI Telemetry
Located at `/dashboard`, the executive dashboard serves as the central operational hub:
- **Instant Metric Cards**: Live counters for Total Revenue (`₹78,940`), Gross Orders (`30`), Total Active SKUs (`15`), and Low Stock Alerts (`1`).
- **Revenue Timeline Area Chart**: Interactive Recharts time-series chart showing 6-month historical sales revenue trajectory.
- **Stock Alert Feed**: Immediate warning flags highlighting out-of-stock items and products nearing minimum thresholds.
- **Recent Activity Ledger**: Real-time listing of the last 8 system transactions and security operations.

### 5.3. Catalog & Inventory Management
Located at `/products`, the product catalog manages the complete lifecycle of inventory items:
- **SKU & Barcode Tracking**: Enforces globally unique SKUs (e.g., `SKU-IND-1001`) and barcode scanning compatibility.
- **Dynamic Search & Multi-Filter**: Real-time filtering by category, supplier, stock status (In Stock, Low Stock, Out of Stock), and full-text keyword search.
- **Reorder Thresholds**: Customizable `minimumStock` limits that trigger proactive warning notifications when inventory dips.
- **Pricing & Margin Control**: Automatic tracking of wholesale purchase cost vs. customer selling price.

### 5.4. Point of Sale (POS) Billing & Auto-Deduction Engine
Located at `/sales`, the sales module acts as the digital cash register:
- **Live Cart System**: Add items by SKU/name, adjust quantities, and apply line-item pricing.
- **Real-Time Stock Availability Validation**: Rejects sales requests if requested quantity exceeds current warehouse stock with informative error messages.
- **Atomic Stock Deduction**: Automatically decreases product stock levels upon transaction completion using atomic `$inc` MongoDB operators.
- **Multi-Payment Support**: Handles modern Indian payment channels:
  - **UPI** (Google Pay, PhonePe, Paytm, BHIM)
  - **Cash**
  - **Card** (Debit / Credit)
  - **Bank Transfer** (NEFT / IMPS)
- **Auto Invoice Generation**: Creates formatted serial invoices (`INV-2026-XXXX`) with calculated 18% GST and optional discount deductions.

### 5.5. Procurement & Purchase Order Workflow
Located at `/purchases`, the purchase module manages incoming vendor supply chains:
- **Purchase Order (PO) Creation**: Assign PO numbers (`PUR-2026-XXXX`) tied to registered suppliers.
- **Multi-Item Procurement**: Add multiple line items with verified wholesale purchase prices.
- **Automated Inventory Restocking**: Once a purchase order is submitted, the system automatically increments the inventory stock of all listed items.
- **Payment Settlement Tracking**: Categorized by `paid`, `pending`, and `partial` procurement balances.

### 5.6. Supplier Directory & Relationship Management
Located at `/suppliers`, the supplier directory maintains full vendor transparency:
- 5 pre-seeded vendors across major Indian tech hubs (Surat, Ahmedabad, Mumbai, New Delhi).
- Tracks official GST numbers, contact persons, primary phone numbers, emails, and physical dispatch addresses.
- View supplier-specific purchase history and product supply matrices.

### 5.7. Staff & Employee Management
Located at `/staff` *(Admin Only)*:
- Add, edit, deactivate, or assign employee IDs (`EMP-1001` through `EMP-1003`).
- Toggle operational roles between `staff` and `admin`.
- Track employee last login timestamps and account activation status.

### 5.8. Immutable Audit Trail & Activity Logs
Located at `/activity-logs` *(Admin Only)*:
- Centralized audit ledger recording security events, user logins, data seeding events, and system settings changes.
- Records user ObjectId, action name, target module, description, and client IP addresses.

### 5.9. Notification Center & Threshold Alerts
Located at `/notifications`:
- Real-time stock health notifications (`Low Stock Warning`, `Out of Stock Alert`).
- Prioritized by severity (`low`, `medium`, `high`) and categorized by system module.
- Interactive mark-as-read controls and unread count badges in top navigation bar.

### 5.10. Financial Intelligence & Multi-Dimension Reporting
Located at `/reports` *(Admin Only)*:
- **Sales Analytics**: Total sales volume, gross revenue, average order value, payment method breakdowns.
- **Procurement Expenditure**: Supplier purchase volumes, capital outflow, and pending payables.
- **Inventory Valuation**: Real-time calculation of total stored asset value (`₹2,37,970` cost vs. `₹3,71,902` potential retail sales value).
- **Profit & Loss (P&L) Statement**: Item-level Cost of Goods Sold (COGS) subtraction yielding Gross Profit (`₹28,100`) and gross margins (`35.60%`).
- **Data Export**: Export filtered reports to CSV/Excel for external accounting.

### 5.11. Global Settings & Localization Engine
Located at `/settings` *(Admin Only)*:
- Configures business trading name, logo, contact emails, tax identifiers (GSTIN), currency symbols (`₹`), and timezone (`Asia/Kolkata`).
- Sets custom invoice prefixes (`INV-2026-`), starting counter numbers (`1001`), and printable invoice legal footers.
- Manages security parameters: session timeouts, minimum password length, and maximum login attempt thresholds.

---

## 6. Frontend Engineering & UI/UX Design System

The InventIQ client application is engineered around an ultra-clean, minimalist design language inspired by modern enterprise design systems (Stripe, Notion, Linear, Vercel):

### Core Design Principles
1. **Monochrome Neutrality**: Uses a refined zinc/slate color palette (`#111827`, `#4B5563`, `#9CA3AF`, `#F9FAFB`) preventing visual clutter and prioritizing data legibility.
2. **Skeleton Loading States**: Implements shimmer skeleton layouts (`SkeletonCard`, `SkeletonTable`) instead of generic spinner icons to eliminate layout shifts (CLS).
3. **Responsive Navigation Layout**: Persistent desktop sidebar paired with a top utility bar containing active user profile dropdowns, system notifications, and mobile drawer toggles.
4. **Resilient HTTP Communication**: Axios request interceptor injects the Bearer token automatically, while the response interceptor detects `401 Unauthorized` states to cleanly reset expired sessions.

---

## 7. Backend Architecture & Middleware Pipeline

The Express backend uses a layered architecture ensuring strict separation between routing, business logic, and database operations:

```
server/
├── src/
│   ├── config/             # Database connection & connection retry logic
│   ├── controllers/        # Express request/response controllers (13 modules)
│   ├── middleware/         # Auth verification, RBAC guards, global error handler
│   ├── models/             # Mongoose schemas & validation rules (10 models)
│   ├── routes/             # REST endpoint route definitions & parameter mapping
│   ├── services/           # Reusable business logic & helper utilities
│   ├── utils/              # Standardized API response formatters & token utilities
│   ├── validators/         # Input sanitization and payload validators
│   ├── seedDatabase.js     # Enterprise data seeder script
│   └── server.js           # Server bootstrap & Express application entry point
├── .env                    # Environment variables configuration
└── package.json            # Server package manifest & scripts
```

### Express Request Processing Lifecycle
1. **CORS Validation**: Cross-origin inspection verifying requests from `http://localhost:3000` and `http://localhost:5173`.
2. **Body Parsers**: Native JSON and URL-encoded body decoding.
3. **Diagnostic Logger**: Intercepts every inbound request and logs timestamp, HTTP verb, and path:
   `[HTTP] 2026-10-04T07:06:22.501Z | GET /api/reports/sales`
4. **Authentication (`protect`)**: Extracts and verifies JWT from `Authorization: Bearer <token>`. Attaches decoded user document to `req.user`.
5. **Authorization (`authorize('admin')`)**: Evaluates `req.user.role`. Returns `403 Forbidden` if role lacks clearance.
6. **Controller Execution**: Executes controller with `async/await` blocks wrapped in `try/catch`.
7. **Unified Error Handler**: Intercepts unhandled rejections, Mongoose validation errors, duplicate keys (`E11000`), and returns consistent `{ success: false, message: ... }` responses.

---

## 8. Comprehensive REST API Reference

All protected endpoints require the HTTP header:
`Authorization: Bearer <JWT_TOKEN>`

### 8.1. System Health
| Method | Endpoint | Access | Description |
| :--- | :--- | :--- | :--- |
| `GET` | `/api/health` | Public | Returns database connection status and server uptime |

### 8.2. Authentication (`/api/auth`)
| Method | Endpoint | Access | Request Payload | Description |
| :--- | :--- | :--- | :--- | :--- |
| `POST` | `/api/auth/login` | Public | `{ email, password }` | Authenticates user; returns JWT token & user profile |
| `GET` | `/api/auth/me` | Protected | None | Returns profile of currently authenticated user |
| `PUT` | `/api/auth/profile` | Protected | `{ fullName, phone, ... }` | Updates authenticated user profile details |
| `PUT` | `/api/auth/change-password`| Protected | `{ currentPassword, newPassword }` | Changes user password |

### 8.3. Product Catalog (`/api/products`)
| Method | Endpoint | Access | Query / Payload | Description |
| :--- | :--- | :--- | :--- | :--- |
| `GET` | `/api/products` | Protected | `?page=1&limit=10&search=&category=` | Paginated product listing with filters |
| `GET` | `/api/products/:id` | Protected | URL parameter `id` | Fetches single product details |
| `POST` | `/api/products` | Admin | Product schema fields | Creates a new catalog item |
| `PUT` | `/api/products/:id` | Admin | Product schema fields | Updates existing product |
| `DELETE` | `/api/products/:id` | Admin | URL parameter `id` | Deletes or deactivates product |

### 8.4. Point of Sale Sales (`/api/sales`)
| Method | Endpoint | Access | Request Payload | Description |
| :--- | :--- | :--- | :--- | :--- |
| `GET` | `/api/sales` | Protected | `?page=1&limit=20&paymentMethod=` | Retrieves sales transaction history |
| `GET` | `/api/sales/:id` | Protected | URL parameter `id` | Fetches single sale invoice |
| `POST` | `/api/sales` | Protected | `{ items: [{ product, quantity }], paymentMethod }` | Creates sale & decrements stock atomically |

### 8.5. Procurement Purchases (`/api/purchases`)
| Method | Endpoint | Access | Request Payload | Description |
| :--- | :--- | :--- | :--- | :--- |
| `GET` | `/api/purchases` | Protected | `?page=1&limit=20` | Retrieves purchase order history |
| `POST` | `/api/purchases` | Protected | `{ supplier, items: [{ product, quantity, purchasePrice }] }` | Creates PO & increments stock atomically |

### 8.6. Financial & Analytical Reports (`/api/reports`)
| Method | Endpoint | Access | Description |
| :--- | :--- | :--- | :--- |
| `GET` | `/api/reports/sales` | Admin | Aggregated sales volume, revenue, and average order value |
| `GET` | `/api/reports/purchases` | Admin | Aggregated purchase expenditure and supplier totals |
| `GET` | `/api/reports/inventory` | Admin | Stock valuation, potential revenue, low/out-of-stock counts |
| `GET` | `/api/reports/profit` | Admin | Comprehensive P&L statement, COGS, and Gross Profit |
| `GET` | `/api/reports/product-performance` | Admin | Best-selling products ranked by revenue and units sold |
| `GET` | `/api/reports/supplier-performance` | Admin | Vendor reliability and total procurement volume |
| `GET` | `/api/reports/export` | Admin | Exports report data in CSV format |

### 8.7. Management Endpoints
- **`/api/categories`**: Category taxonomy CRUD
- **`/api/suppliers`**: Vendor directory CRUD
- **`/api/staff`**: Employee account management (Admin only)
- **`/api/settings`**: Global store configuration (Admin only)
- **`/api/notifications`**: System alerts & low-stock triggers
- **`/api/activity-logs`**: Audit trail records (Admin only)

---

## 9. Installation, Environment & Execution Guide

### Prerequisites
- **Node.js**: v18.x, v20.x, or v22.x (Recommended: v22 LTS)
- **npm**: v9.x or v10.x (or **Bun** v1.3+)
- **MongoDB**: Local MongoDB instance (`mongodb://127.0.0.1:27017/inventiq`) or MongoDB Atlas URI

### 1. Repository Setup & Dependencies
Clone the repository and install dependencies in both client and server:
```bash
# Clone the repository
git clone https://github.com/your-username/inventiq.git
cd InventIQ

# Install server dependencies
cd server
npm install

# Install client dependencies
cd ../client
npm install
```

### 2. Environment Variables Configuration

#### Backend Configuration (`server/.env`):
```env
PORT=5000
NODE_ENV=development
MONGODB_URI=mongodb://127.0.0.1:27017/inventiq
CLIENT_URL=http://localhost:3000
JWT_SECRET=inventiq_super_secret_jwt_key_2026_secure
JWT_EXPIRES_IN=7d
```

#### Frontend Configuration (`client/.env`):
```env
VITE_API_BASE_URL=http://localhost:5000/api
```

### 3. Database Population (Seed Script)
Populate the database with the streamlined Indian electronics retail dataset (15 products, 5 suppliers, 3 staff accounts, 15 purchases, 30 sales):
```bash
cd server
node src/seedDatabase.js
```

### 4. Running the Application

You can launch both the backend server and frontend client concurrently using the root npm script:
```bash
# From the root InventIQ folder:
npm run dev
```

Alternatively, run each service in separate terminal windows:
```bash
# Terminal 1 - Backend Server (Port 5000)
cd server
npm run dev

# Terminal 2 - Frontend Application (Port 3000)
cd client
npm run dev
```

Once started:
- **Web Application**: Open [http://localhost:3000](http://localhost:3000)
- **Backend API**: Accessible at [http://localhost:5000](http://localhost:5000)
- **API Health Check**: [http://localhost:5000/api/health](http://localhost:5000/api/health)

---

## 10. Default Demo Credentials

The seeded database includes pre-configured administrative and operational staff accounts:

| Role | Email Address | Password | Name & Employee ID | Permitted Scope |
| :--- | :--- | :--- | :--- | :--- |
| **Super Admin** | `admin@inventiq.com` | `admin123` | Kunj Vaghani (`EMP-1001`) | **Full Access** (Reports, Staff, Settings, Logs, POS) |
| **Sales Staff** | `staff@inventiq.com` | `staff123` | Priya Patel (`EMP-1002`) | **Operational** (POS Sales, Products, Stock View) |
| **Sales Staff** | `kunal.shah@inventiq.com` | `staff123` | Kunal Shah (`EMP-1003`) | **Operational** (POS Sales, Products, Stock View) |
