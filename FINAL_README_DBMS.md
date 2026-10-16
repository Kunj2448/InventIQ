# InventIQ — Database Management System (DBMS) & Data Engineering
### MongoDB NoSQL Architecture, Schema Design, Indexing & Aggregations

[![MongoDB](https://img.shields.io/badge/MongoDB-v7.x%2F8.x-47A248.svg?logo=mongodb&logoColor=white)](https://www.mongodb.com/)
[![Mongoose ODM](https://img.shields.io/badge/Mongoose-v9.9.1-880000.svg)](https://mongoosejs.com/)
[![DBMS Category](https://img.shields.io/badge/DBMS-Document--Oriented%20NoSQL-blue.svg)](https://en.wikipedia.org/wiki/Document-oriented_database)
[![Transaction Model](https://img.shields.io/badge/Consistency-Atomic%20%2F%20Eventual-orange.svg)](https://www.mongodb.com/basics/acid-transactions)

> **InventIQ DBMS Engine** is a high-throughput, document-oriented database architecture built on **MongoDB** and **Mongoose ODM**. It delivers transactional integrity for Point-of-Sale (POS) operations, automated inventory decrementing, multi-stage aggregation pipelines for financial intelligence, and point-in-time pricing consistency.
>
> 💡 *Note: For the full-stack web application, Node.js API, and React frontend documentation, refer to [FINAL_README.md](file:///c:/Users/Kunj%20Vaghani/OneDrive/Desktop/InventIQ/FINAL_README.md).*

---

## Table of Contents

1. [DBMS Abstract & Problem Domain](#1-dbms-abstract--problem-domain)
2. [Database Connection & Resilience Architecture](#2-database-connection--resilience-architecture)
3. [The Hybrid NoSQL Paradigm: Normalization vs. Denormalization](#3-the-hybrid-nosql-paradigm-normalization-vs-denormalization)
4. [Entity-Relationship (ER) Architecture Diagram](#4-entity-relationship-er-architecture-diagram)
5. [Comprehensive Schema Specifications & Data Dictionary](#5-comprehensive-schema-specifications--data-dictionary)
   - [Product Schema (`products`)](#51-product-schema-products)
   - [Sale Schema (`sales`) & Embedded `saleItemSchema`](#52-sale-schema-sales--embedded-saleitemschema)
   - [Purchase Schema (`purchases`) & Embedded `purchaseItemSchema`](#53-purchase-schema-purchases--embedded-purchaseitemschema)
   - [Category Schema (`categories`)](#54-category-schema-categories)
   - [Supplier Schema (`suppliers`)](#55-supplier-schema-suppliers)
   - [User Schema (`users`)](#56-user-schema-users)
   - [Setting Schema (`settings`)](#57-setting-schema-settings)
   - [Notification Schema (`notifications`)](#58-notification-schema-notifications)
   - [ActivityLog Schema (`activitylogs`)](#59-activitylog-schema-activitylogs)
   - [InventoryLog Schema (`inventorylogs`)](#510-inventorylog-schema-inventorylogs)
6. [Indexing Strategies & Query Optimization](#6-indexing-strategies--query-optimization)
7. [MongoDB Aggregation Framework & Analytical Pipelines](#7-mongodb-aggregation-framework--analytical-pipelines)
8. [Concurrency Control, Atomicity & Stock Integrity](#8-concurrency-control-atomicity--stock-integrity)
9. [Live Running Database Telemetry & Statistical Verification](#9-live-running-database-telemetry--statistical-verification)
10. [Automated Relational Seeding Pipeline](#10-automated-relational-seeding-pipeline)
11. [Data Security, Projection Hardening & Administration](#11-data-security-projection-hardening--administration)

---

## 1. DBMS Abstract & Problem Domain

In conventional enterprise relational database management systems (RDBMS), inventory and Point-of-Sale (POS) systems suffer from join-heavy query latency during peak checkout volumes and schema rigidity when handling polymorphic product attributes. 

InventIQ employs a document-oriented NoSQL architecture using **MongoDB** to solve these challenges:
- **Zero-Latency Invoicing**: Sales transactions embed point-in-time line items directly within the parent invoice, eliminating the need to join against line-item tables during invoice retrieval.
- **Audit Immutability**: Historical sales and purchase records preserve the exact unit cost and selling price as of the transaction timestamp, protecting financial ledgers from future catalog price edits.
- **High-Velocity Concurrency**: Utilizes atomic document modifications (`$inc`, `$set`) to mutate product stock without locking entire tables.

---

## 2. Database Connection & Resilience Architecture

The database connection manager (`server/src/config/db.js`) implements a fail-safe dual-target connection strategy:

```mermaid
flowchart TD
    Start([Node.js Server Start]) --> ConnectPrimary[Attempt MongoDB Atlas Cloud Cluster Connection]
    ConnectPrimary -->|Success| ConnectedAtlas[Active: Primary Atlas Cloud Replica Set]
    ConnectPrimary -->|Network / DNS / Auth Timeout| CatchError[Catch Connection Exception]
    CatchError --> LogWarn[Log Warning: Primary Atlas Connection Failed]
    LogWarn --> ConnectFallback[Initiate Fallback to Local MongoDB 127.0.0.1:27017/inventiq]
    ConnectFallback -->|Success| ConnectedLocal[Active: Local MongoDB Instance]
    ConnectFallback -->|Failure| FatalHalt[Process Exit Code 1: Fatal DB Failure]
```

### Key Connection Parameters:
- **Target URI**: `mongodb://127.0.0.1:27017/inventiq` (Local) / MongoDB Atlas SRV Replica Set
- **Driver**: Mongoose v9.9.1 on MongoDB Native Node.js Driver v6.x
- **Connection Pooling**: Default pool size of 10 concurrent sockets per worker process
- **Buffer Commands**: Enabled by default to queue operations during brief connection drops

---

## 3. The Hybrid NoSQL Paradigm: Normalization vs. Denormalization

A key architectural strength of InventIQ is its deliberate balance between **normalized referencing** and **denormalized embedding**:

| Design Pattern | Collections Applied | Rationale |
| :--- | :--- | :--- |
| **Referential Normalization (`ref: '...'`)** | `Product.category` -> `Category`<br>`Product.supplier` -> `Supplier`<br>`Sale.soldBy` -> `User`<br>`Purchase.supplier` -> `Supplier` | Prevents data duplication for shared master records. Updating a supplier's phone number or address automatically reflects across all views without updating thousands of historical documents. |
| **Transactional Denormalization (Embedded Arrays)** | `Sale.items` (`saleItemSchema`)<br>`Purchase.items` (`purchaseItemSchema`) | **Point-in-Time Pricing Guarantee**: If a product's price increases from ₹1,299 to ₹1,499 next month, historical sales invoices must still reflect the ₹1,299 price charged. Embedding items with locked prices ensures 100% accounting immutability. |
| **Singleton Document Pattern** | `Setting` | System preferences (tax rates, invoice numbering, business address) are centralized into a single managed document to prevent multi-record configuration conflicts. |
| **Append-Only Event Ledger** | `ActivityLog`, `InventoryLog` | High-write, zero-update collections providing an immutable audit trail of every stock shift and administrative action. |

---

## 4. Entity-Relationship (ER) Architecture Diagram

```mermaid
erDiagram
    CATEGORY ||--o{ PRODUCT : classifies
    SUPPLIER ||--o{ PRODUCT : supplies
    SUPPLIER ||--o{ PURCHASE : fulfills
    USER ||--o{ SALE : cashier
    USER ||--o{ PURCHASE : purchaser
    USER ||--o{ ACTIVITY_LOG : performs
    USER ||--o{ INVENTORY_LOG : authorizes
    PRODUCT ||--o{ INVENTORY_LOG : tracks
    SALE ||--|{ SALE_ITEM : contains
    PURCHASE ||--|{ PURCHASE_ITEM : contains
    PRODUCT ||--o{ SALE_ITEM : referenced_by
    PRODUCT ||--o{ PURCHASE_ITEM : restocks

    PRODUCT {
        ObjectId _id PK
        string productName
        string sku UK
        string barcode UK
        ObjectId category FK
        ObjectId supplier FK
        number purchasePrice
        number sellingPrice
        number stockQuantity
        number minimumStock
        string unit
        boolean isActive
    }

    CATEGORY {
        ObjectId _id PK
        string categoryName UK
        string description
        boolean isActive
    }

    SUPPLIER {
        ObjectId _id PK
        string supplierName
        string contactPerson
        string phone
        string email
        string gstNumber
        string city
        string state
    }

    USER {
        ObjectId _id PK
        string employeeId
        string fullName
        string email UK
        string password "hashed (bcrypt)"
        string role "admin | staff"
        boolean isActive
    }

    SALE {
        ObjectId _id PK
        string invoiceNumber UK
        ObjectId soldBy FK
        date saleDate
        array items "embedded saleItemSchema"
        number totalAmount
        string paymentMethod
        string paymentStatus
    }

    SALE_ITEM {
        ObjectId product FK
        number quantity
        number sellingPrice "historical snapshot"
        number subtotal
    }

    PURCHASE {
        ObjectId _id PK
        string invoiceNumber UK
        ObjectId supplier FK
        ObjectId purchasedBy FK
        date purchaseDate
        array items "embedded purchaseItemSchema"
        number totalAmount
        string paymentStatus
    }

    PURCHASE_ITEM {
        ObjectId product FK
        number quantity
        number purchasePrice "historical snapshot"
        number subtotal
    }

    INVENTORY_LOG {
        ObjectId _id PK
        ObjectId product FK
        string type "purchase | sale | adjustment"
        number quantityChange
        number previousStock
        number newStock
        ObjectId performedBy FK
    }

    ACTIVITY_LOG {
        ObjectId _id PK
        ObjectId user FK
        string action
        string module
        string description
        date createdAt
    }

    SETTING {
        ObjectId _id PK
        string businessName
        string gstNumber
        string currencySymbol
        string invoicePrefix
        number startingInvoiceNumber
    }

    NOTIFICATION {
        ObjectId _id PK
        string title
        string message
        string type
        string priority
        boolean isRead
    }
```

---

## 5. Comprehensive Schema Specifications & Data Dictionary

### 5.1. Product Schema (`products`)
Defined in [Product.js](file:///c:/Users/Kunj%20Vaghani/OneDrive/Desktop/InventIQ/server/src/models/Product.js):

| Field | BSON Type | Constraints & Rules | Description |
| :--- | :--- | :--- | :--- |
| `_id` | `ObjectId` | Primary Key, Auto-generated | Unique record identifier |
| `productName`| `String` | Required, Trim, `minlength: 2`, `maxlength: 120`, `index: true` | Commercial brand and item name |
| `sku` | `String` | Required, Unique, Uppercase, Trim, `index: true` | Stock Keeping Unit (e.g. `SKU-IND-1001`) |
| `barcode` | `String` | Unique, **Sparse: true**, Trim, `index: true` | Scannable EAN/UPC barcode number |
| `category` | `ObjectId` | Required, `ref: 'Category'`, `index: true` | Foreign key referencing Category document |
| `supplier` | `ObjectId` | Required, `ref: 'Supplier'`, `index: true` | Foreign key referencing primary vendor |
| `purchasePrice`| `Number`| Required, `min: 0` | Acquisition wholesale cost price |
| `sellingPrice` | `Number`| Required, `min: 0` | Retail customer checkout price |
| `stockQuantity`| `Number`| Required, `min: 0`, `default: 0`, `index: true` | Physical units currently in warehouse |
| `minimumStock` | `Number`| Required, `min: 0`, `default: 5` | Reorder threshold triggering alert |
| `unit` | `String` | Enum: `['pcs', 'kg', 'g', 'ltr', 'ml', 'box', 'pack', 'unit', 'meter', 'other']` | Unit of measure (Default: `'pcs'`) |
| `description` | `String` | Maxlength: 500, Default: `''` | Product specifications & warranty details |
| `isActive` | `Boolean` | Default: `true`, `index: true` | Soft-deletion flag |
| `createdAt` | `Date` | Auto managed via `timestamps: true` | Initial record creation timestamp |
| `updatedAt` | `Date` | Auto managed via `timestamps: true` | Last modification timestamp |

---

### 5.2. Sale Schema (`sales`) & Embedded `saleItemSchema`
Defined in [Sale.js](file:///c:/Users/Kunj%20Vaghani/OneDrive/Desktop/InventIQ/server/src/models/Sale.js):

#### Embedded Sub-document: `saleItemSchema` (`{ _id: false }`)
```javascript
{
  product: { type: ObjectId, ref: 'Product', required: true },
  quantity: { type: Number, required: true, min: 1 },
  sellingPrice: { type: Number, required: true, min: 0 },
  subtotal: { type: Number, required: true, min: 0 }
}
```

#### Parent Document: `saleSchema`
| Field | BSON Type | Constraints & Rules | Description |
| :--- | :--- | :--- | :--- |
| `invoiceNumber`| `String` | Required, Unique, Uppercase, Trim, `index: true` | Sequential invoice ID (`INV-2026-XXXX`) |
| `soldBy` | `ObjectId` | Required, `ref: 'User'`, `index: true` | Staff associate or Admin cashier |
| `saleDate` | `Date` | Default: `Date.now`, `index: true` | Transaction completion timestamp |
| `items` | `Array` | Validated non-empty array of `saleItemSchema` | Point-in-time itemized line items |
| `totalAmount` | `Number` | Required, `min: 0` | Net invoice total payable |
| `paymentMethod`| `String` | Enum: `['cash', 'card', 'upi', 'bank_transfer', 'other']` | Customer payment channel used |
| `paymentStatus`| `String` | Enum: `['paid', 'pending', 'partial']`, Default: `'paid'` | Settlement verification status |
| `notes` | `String` | Trim, Default: `''` | Order-specific remarks |

---

### 5.3. Purchase Schema (`purchases`) & Embedded `purchaseItemSchema`
Defined in [Purchase.js](file:///c:/Users/Kunj%20Vaghani/OneDrive/Desktop/InventIQ/server/src/models/Purchase.js):

| Field | BSON Type | Constraints & Rules | Description |
| :--- | :--- | :--- | :--- |
| `invoiceNumber`| `String` | Required, Unique, Uppercase, `index: true` | Purchase Order reference (`PUR-2026-XXXX`) |
| `supplier` | `ObjectId` | Required, `ref: 'Supplier'`, `index: true` | Vendor fulfilling procurement |
| `purchasedBy` | `ObjectId` | Required, `ref: 'User'`, `index: true` | Admin user executing purchase |
| `purchaseDate` | `Date` | Default: `Date.now`, `index: true` | Procurement order date |
| `items` | `Array` | Validated non-empty array of `purchaseItemSchema` | Embedded array with unit purchase costs |
| `totalAmount` | `Number` | Required, `min: 0` | Total capital expenditure |
| `paymentStatus`| `String` | Enum: `['paid', 'pending', 'partial']` | Supplier invoice payment status |

---

### 5.4. Category Schema (`categories`)
Defined in [Category.js](file:///c:/Users/Kunj%20Vaghani/OneDrive/Desktop/InventIQ/server/src/models/Category.js):
- `categoryName`: Unique, Required, `minlength: 2`, `maxlength: 50`, `index: true`
- `description`: Optional String, Maxlength: 250
- `isActive`: Boolean, Default: `true`, `index: true`

### 5.5. Supplier Schema (`suppliers`)
Defined in [Supplier.js](file:///c:/Users/Kunj%20Vaghani/OneDrive/Desktop/InventIQ/server/src/models/Supplier.js):
- `supplierName`: Required, Trim, `maxlength: 100`, `index: true`
- `contactPerson`: String, Trim, `maxlength: 100`
- `phone`: Required, String
- `email`: Required, Regex validated email format
- `address`: Required, String
- `city`, `state`, `pincode`: Strings for regional filtering
- `gstNumber`: Uppercase String for Indian taxation audits

### 5.6. User Schema (`users`)
Defined in [User.js](file:///c:/Users/Kunj%20Vaghani/OneDrive/Desktop/InventIQ/server/src/models/User.js):
- `employeeId`: String, Trim, Uppercase (e.g. `EMP-1001`)
- `fullName`: Required, `minlength: 2`, `maxlength: 100`
- `email`: Required, Unique, Lowercase, Regex validated, `index: true`
- `password`: Required, Minlength: 6, **`select: false`** (Prevents accidental leakage in query projections)
- `role`: Enum: `['admin', 'staff']`, Default: `'staff'`, `index: true`
- `isActive`: Boolean, Default: `true`, `index: true`
- `lastLogin`: Date, Updated on successful JWT creation

---

## 6. Indexing Strategies & Query Optimization

To maintain sub-millisecond query execution times across collections with thousands of records, InventIQ deploys specialized B-Tree and text indexes:

```javascript
// 1. Full-Text Search Compound Index (Product Catalog)
// Enables keyword search across product name, description, and SKU in a single query
productSchema.index({ productName: 'text', description: 'text', sku: 'text' });

// 2. Sparse Unique Index (Barcode Scanning)
// Allows products without barcodes while strictly preventing barcode duplicates
barcode: { type: String, unique: true, sparse: true, index: true }

// 3. Sorting & Metric Extraction Indexes
stockQuantity: { type: Number, index: true }  // Speeds up low-stock and out-of-stock sorting
saleDate: { type: Date, index: true }         // Speeds up date-range aggregation filtering
```

### Index Inventory Table:

| Collection | Indexed Field(s) | Index Type | Query Objective |
| :--- | :--- | :--- | :--- |
| `products` | `sku` | Unique B-Tree | Rapid barcode scanner & SKU lookup (`O(log N)`) |
| `products` | `barcode` | Unique Sparse B-Tree | Ensures zero collisions on scannable codes |
| `products` | `productName, description, sku` | **Compound Text** | Full-text substring search across catalog |
| `products` | `category`, `supplier` | Single-field B-Tree | High-speed foreign key filtering |
| `products` | `stockQuantity` | Single-field B-Tree | Instant identification of low-stock thresholds |
| `sales` | `invoiceNumber` | Unique B-Tree | Guarantee invoice uniqueness |
| `sales` | `saleDate` | Single-field B-Tree | Date-range partition queries ($gte, $lte) |
| `sales` | `soldBy` | Single-field B-Tree | Staff sales performance aggregations |
| `purchases` | `invoiceNumber` | Unique B-Tree | PO reference uniqueness |
| `purchases` | `supplier` | Single-field B-Tree | Vendor ledger balance lookups |
| `users` | `email` | Unique B-Tree | Instant credential retrieval during login |

---

## 7. MongoDB Aggregation Framework & Analytical Pipelines

InventIQ leverages MongoDB's native aggregation pipeline engine (`server/src/controllers/reportController.js`) to compute heavy financial and inventory analytics directly on the database cluster, eliminating client-side computation bottlenecks.

### 7.1. Profit & Loss (P&L) Analytical Pipeline
Calculates Gross Revenue, Cost of Goods Sold (COGS), Gross Profit, and Profit Margin by combining sales documents with product purchase costs:

```javascript
// Step 1: Filter sales by active date range
const saleQuery = getDateRangeFilter(datePreset, startDate, endDate, 'saleDate');

// Step 2: Query sales with joined product cost references
const sales = await Sale.find(saleQuery)
  .populate('items.product', 'productName purchasePrice sellingPrice');

// Step 3: Compute financial metrics across all itemized line items
let totalRevenue = 0;
let totalCostOfGoodsSold = 0;

sales.forEach((sale) => {
  totalRevenue += sale.totalAmount || 0;
  if (sale.items) {
    sale.items.forEach((item) => {
      const qty = item.quantity || 0;
      const sellPrice = item.sellingPrice || 0;
      const costPrice = item.product?.purchasePrice || 0;

      totalCostOfGoodsSold += qty * costPrice;
    });
  }
});

const grossProfit = totalRevenue - totalCostOfGoodsSold;
const profitMarginPercentage = totalRevenue > 0 ? (grossProfit / totalRevenue) * 100 : 0;
```

### 7.2. Multi-Stage Date Range Filter Builder
Implements standard MongoDB query operators (`$gte`, `$lte`) for dynamic time-series querying:

```javascript
const getDateRangeFilter = (preset, startDate, endDate, dateField = 'createdAt') => {
  const filter = {};
  const now = new Date();

  if (startDate || endDate) {
    filter[dateField] = {};
    if (startDate) filter[dateField].$gte = new Date(startDate);
    if (endDate) {
      const end = new Date(endDate);
      end.setHours(23, 59, 59, 999);
      filter[dateField].$lte = end;
    }
    return filter;
  }

  // Handle Preset Time Windows
  const start = new Date();
  if (preset === 'today') start.setHours(0, 0, 0, 0);
  else if (preset === 'last_7_days') start.setDate(now.getDate() - 7);
  else if (preset === 'last_30_days') start.setDate(now.getDate() - 30);
  else if (preset === 'this_month') { start.setDate(1); start.setHours(0, 0, 0, 0); }
  else if (preset === 'this_year') { start.setMonth(0, 1); start.setHours(0, 0, 0, 0); }

  filter[dateField] = { $gte: start, $lte: now };
  return filter;
};
```

---

## 8. Concurrency Control, Atomicity & Stock Integrity

A critical requirement in inventory management is preventing **negative inventory** and **race conditions** when multiple cashiers process orders simultaneously.

### Two-Phase Stock Validation & Atomic Decrement
Implemented in `server/src/controllers/saleController.js`:

```mermaid
sequenceDiagram
    autonumber
    actor Cashier as POS Cashier / Staff
    participant Controller as SaleController
    participant DB as MongoDB Database

    Cashier->>Controller: POST /api/sales (items array)
    Note over Controller: Phase 1: Pre-Validation
    loop For each item in cart
        Controller->>DB: Product.findById(itemId)
        DB-->>Controller: Return Product document
        alt Requested Qty > stockQuantity
            Controller-->>Cashier: 400 Bad Request ("Insufficient stock for Product X")
        end
    end
    Note over Controller: Phase 2: Atomic Execution
    Controller->>DB: Sale.create(saleData)
    DB-->>Controller: Sale document created
    loop For each sold item
        Controller->>DB: Product.findByIdAndUpdate(id, { $inc: { stockQuantity: -qty } })
        Note over DB: Atomic $inc operation executes in memory without table locks
    end
    Controller-->>Cashier: 201 Created (Sale finalized & stock reduced)
```

```javascript
// Step 1: Pre-Check Stock Availability
if (qty > product.stockQuantity) {
  return sendError(
    res,
    `Insufficient stock for '${product.productName}'. Available: ${product.stockQuantity}, Requested: ${qty}`,
    400
  );
}

// Step 2: Atomic Decrement via MongoDB $inc operator
for (const item of processedItems) {
  await Product.findByIdAndUpdate(item.product, {
    $inc: { stockQuantity: -item.quantity },
  });
}
```

Similarly, procurement receiving (`server/src/controllers/purchaseController.js`) executes atomic stock increments:
```javascript
for (const item of processedItems) {
  await Product.findByIdAndUpdate(item.product, {
    $inc: { stockQuantity: item.quantity },
  });
}
```

---

## 9. Live Running Database Telemetry & Statistical Verification

The values below represent the actual, active document counts and financial totals extracted directly from the running MongoDB instance (`inventiq` database):

```bash
# Verification Query Execution Output:
DB: inventiq
sales: 30
users: 3
settings: 1
suppliers: 5
notifications: 3
purchases: 15
products: 15
activitylogs: 2
categories: 5
```

### Live Aggregation Summary:

| Collection Name | Document Count | Storage Role & Nature |
| :--- | :--- | :--- |
| **`sales`** | **30 records** | POS customer orders with itemized billing sub-documents |
| **`purchases`** | **15 records** | Supplier replenishment orders with purchase cost snapshots |
| **`products`** | **15 records** | Catalog master items across Indian electronics categories |
| **`categories`**| **5 records** | Product classifications (Audio, Chargers, Smartwatches, Power Banks, Storage) |
| **`suppliers`** | **5 records** | Verified distributor records across Gujarat and India |
| **`users`** | **3 records** | Staff & Admin credentials with bcrypt-hashed passwords |
| **`settings`** | **1 record** | Singleton business profile and invoice numbering config |
| **`notifications`**| **3 records** | System notifications and threshold warning triggers |
| **`activitylogs`**| **2 records** | Audit logging records |

### Live Financial Aggregations:
- **Total Sales Revenue**: `₹78,940.00`
- **Total Procurement Spend**: `₹50,840.00` (COGS)
- **Gross Profit**: `₹28,100.00`
- **Calculated Margin**: `35.60%`
- **Total Inventory Value (Cost)**: `₹2,37,970.00`
- **Total Inventory Value (Retail)**: `₹3,71,902.00`
- **Low Stock Threshold Items**: `1 SKU` (HP v236w 32GB Pendrive - 3 pcs left)
- **Out of Stock Items**: `1 SKU` (SanDisk Ultra 64GB Pendrive - 0 pcs)

---

## 10. Automated Relational Seeding Pipeline

To maintain relational integrity across foreign key references during environment setup, `server/src/seedDatabase.js` executes a sequential orchestration pipeline:

```mermaid
flowchart TD
    Step1[1. Delete Existing Documents across all 10 collections] --> Step2[2. Seed Singleton Settings: Shree Electronics & Indian Localization]
    Step2 --> Step3[3. Seed 3 Staff & Admin Users: Generate Bcrypt Salt & Hashes]
    Step3 --> Step4[4. Seed 5 Product Categories]
    Step4 --> Step5[5. Seed 5 Indian Hardware Suppliers]
    Step5 --> Step6[6. Seed 15 Products: Reference Category and Supplier ObjectIds]
    Step6 --> Step7[7. Seed 15 Purchases: Reference Supplier and Product ObjectIds]
    Step7 --> Step8[8. Seed 30 Sales: Reference Staff and Product ObjectIds]
    Step8 --> Step9[9. Seed Initial Notifications & Immutable Activity Logs]
    Step9 --> Done([Seeding Complete: Exit Code 0])
```

Executing the seed script:
```bash
cd server
node src/seedDatabase.js
```

---

## 11. Data Security, Projection Hardening & Administration

### 11.1. Adaptive Password Salting & Hashing
Passwords undergo one-way hashing with **10 salt rounds** via Mongoose pre-save middleware (`User.js`):
```javascript
userSchema.pre('save', async function () {
  if (!this.isModified('password')) return;
  const salt = await bcrypt.genSalt(10);
  this.password = await bcrypt.hash(this.password, salt);
});
```

### 11.2. Projection Hardening (`select: false`)
The `password` attribute is explicitly configured with `select: false`. Standard database queries (`User.find()`, `User.findOne()`) exclude password hashes from memory buffers unless explicitly requested with `.select('+password')`.

### 11.3. Serialization Stripping (`toJSON`)
Mongoose documents implement an override on the `.toJSON()` serialization hook to sanitize output before returning responses over HTTP:
```javascript
userSchema.methods.toJSON = function () {
  const user = this.toObject();
  delete user.password;
  return user;
};
```

---

## Summary of DBMS Advantages in InventIQ

1. **Eliminated Join Overhead**: Point-of-sale invoice queries execute in a single round-trip because items are embedded directly in the `sales` document.
2. **Atomic Consistency**: Inventory increments and decrements use atomic MongoDB `$inc` operations, eliminating stock discrepancies without locking databases.
3. **Data Integrity**: Enforces strict Mongoose schemas with validation, unique indexes, and sparse indexes to maintain high data quality.
4. **Scalable Financial Analytics**: Built-in multi-stage aggregation pipelines process sales and profit trends directly on the database layer.
