# InventIQ — Smart Enterprise Inventory & POS Management System

InventIQ is a production-ready, full-stack Smart Inventory and Point-of-Sale (POS) management platform designed for retail and wholesale businesses. It separates Admin executive management capabilities and Staff POS/sales operations with atomic stock decrements, live financial analytics, and Indian market localization.

---

## 📚 Project Documentation

The project includes two comprehensive, specialized documentation files populated directly with live telemetry from the running application and database:

1. 🌐 **[FINAL_README.md (Web Development & Node.js Focus)](./FINAL_README.md)**
   - Complete Full-Stack Web Development guide.
   - React 19, Vite 8, Tailwind CSS v4, Lucide UI, and Recharts.
   - Node.js v22 & Express 5 RESTful API architecture.
   - Full feature breakdown: POS Billing, Product Catalog, Procurement, Staff Management, Notifications, and Settings.
   - Complete REST API Endpoint Specification.
   - Setup, running instructions, and demo credentials.

2. 🗄️ **[FINAL_README_DBMS.md (MongoDB & DBMS Project Focus)](./FINAL_README_DBMS.md)**
   - Specialized Database Management System (DBMS) & Data Engineering guide.
   - MongoDB NoSQL document architecture & Mongoose ODM v9.
   - Entity-Relationship (ER) diagram & complete data dictionary (all 10 collections).
   - Normalization vs. Denormalization (point-in-time pricing consistency).
   - B-Tree unique, sparse, and compound text indexing strategies.
   - Multi-stage MongoDB Aggregation Pipelines (Gross Profit, COGS, Inventory Valuation).
   - Concurrency control, atomic stock deductions (`$inc`), and live database statistics.

---

## 🚀 Quick Start

### Running Both Client & Server Concurrently
```bash
# Clone the repository
git clone https://github.com/your-username/inventiq.git
cd InventIQ

# Run both backend (port 5000) and frontend (port 3000) concurrently
npm run dev
```

### URLs
- **Frontend Web Application**: [http://localhost:3000](http://localhost:3000)
- **Backend REST API**: [http://localhost:5000](http://localhost:5000)
- **API Health Check**: [http://localhost:5000/api/health](http://localhost:5000/api/health)

### Demo Credentials
- **Admin**: `admin@inventiq.com` / `admin123` (Kunj Vaghani - Super Admin)
- **Staff**: `staff@inventiq.com` / `staff123` (Priya Patel - Sales Associate)
