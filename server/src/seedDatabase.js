const mongoose = require('mongoose');
const dotenv = require('dotenv');
const path = require('path');

const { resolveAppEnv, resolveEffectiveDbName } = require('./config/db');

dotenv.config({ path: path.join(__dirname, '../.env') });

const appEnv = resolveAppEnv(process.env.NODE_ENV, process.env.APP_ENV);
if (process.env.NODE_ENV === 'production' || appEnv === 'production' || appEnv === 'staging') {
  console.error('Refusing to run demo database seeder in production or staging environment.');
  process.exit(1);
}
if (process.env.MONGODB_URI) {
  const { dbName } = resolveEffectiveDbName({
    uri: process.env.MONGODB_URI,
    dbNameOverride: process.env.MONGODB_DB_NAME,
    appEnv,
  });
  if (dbName === 'inventiq') {
    console.error('Refusing to run demo database seeder against production "inventiq" database.');
    process.exit(1);
  }
}

const connectDB = require('./config/db');
const User = require('./models/User');
const Category = require('./models/Category');
const Supplier = require('./models/Supplier');
const Product = require('./models/Product');
const Purchase = require('./models/Purchase');
const Sale = require('./models/Sale');
const Setting = require('./models/Setting');
const Notification = require('./models/Notification');
const ActivityLog = require('./models/ActivityLog');

const seedReducedData = async () => {
  try {
    await connectDB();
    console.log('🚀 Clearing existing database collections...');

    await Promise.all([
      User.deleteMany({}),
      Category.deleteMany({}),
      Supplier.deleteMany({}),
      Product.deleteMany({}),
      Purchase.deleteMany({}),
      Sale.deleteMany({}),
      Setting.deleteMany({}),
      Notification.deleteMany({}),
      ActivityLog.deleteMany({}),
      require('./models/InventoryLog').deleteMany({}),
      require('./models/IdempotencyRecord').deleteMany({}),
    ]);

    console.log('✅ Collections cleared.');

    // 1. Seed Singleton Business Setting
    const setting = await Setting.create({
      businessName: 'Shree Electronics & Mobile Accessories',
      ownerName: 'Kunj Vaghani',
      email: 'contact@shreeelectronics.in',
      phone: '+91 98765 43210',
      gstNumber: '24ABCDE1234F1Z5',
      address: 'G-12, Titanium City Center, Ring Road',
      city: 'Surat',
      state: 'Gujarat',
      country: 'India',
      postalCode: '395002',
      currency: 'INR',
      currencySymbol: '₹',
      timeZone: 'Asia/Kolkata',
      invoicePrefix: 'INV-2026-',
      purchasePrefix: 'PUR-2026-',
      startingInvoiceNumber: 1001,
      invoiceFooter: 'Thank you for shopping at Shree Electronics! Goods once sold carry manufacturer warranty.',
      showLogoOnInvoice: true,
      dateFormat: 'DD/MM/YYYY',
    });
    console.log('✅ Localized Settings seeded.');

    // 2. Seed Staff Accounts (3 Members: 1 Admin + 2 Staff)
    const staffData = [
      { employeeId: 'EMP-1001', fullName: 'Kunj Vaghani', email: 'admin@inventiq.com', password: 'admin123', phone: '+91 98765 43210', role: 'admin' },
      { employeeId: 'EMP-1002', fullName: 'Priya Patel', email: 'staff@inventiq.com', password: 'staff123', phone: '+91 97234 56789', role: 'staff' },
      { employeeId: 'EMP-1003', fullName: 'Kunal Shah', email: 'kunal.shah@inventiq.com', password: 'staff123', phone: '+91 98123 45678', role: 'staff' },
    ];

    const users = await User.create(staffData);
    const adminUser = users[0];
    console.log(`✅ ${users.length} Staff accounts seeded.`);

    // 3. Seed Categories (5 Core Categories)
    const categoryData = [
      { categoryName: 'Audio & Bluetooth Earbuds', description: 'Wireless earphones, neckbands, and TWS earbuds', isActive: true },
      { categoryName: 'Chargers & Fast Adapters', description: 'Wall adapters, type-c fast cables, and car chargers', isActive: true },
      { categoryName: 'Smartwatches & Fitness Bands', description: 'Smartwatches with calling and health tracking', isActive: true },
      { categoryName: 'Power Banks & Batteries', description: 'Portable power banks with fast charging support', isActive: true },
      { categoryName: 'Storage Devices & Pendrives', description: 'High-speed USB drives, OTG pendrives, and SSDs', isActive: true },
    ];

    const categories = await Category.create(categoryData);
    console.log(`✅ ${categories.length} Categories seeded.`);

    // 4. Seed Suppliers (5 Verified Regional Suppliers)
    const supplierList = [
      { supplierName: 'Shree Electronics Distributors', contactPerson: 'Rajesh Patel', phone: '+91 98250 11223', email: 'shree@electronics.in', gstNumber: '24ABCDE1234F1Z5', address: 'Ring Road, Surat, Gujarat', city: 'Surat', state: 'Gujarat', pincode: '395002' },
      { supplierName: 'Mahavir Mobile Wholesale', contactPerson: 'Ketan Shah', phone: '+91 98240 22334', email: 'mahavir@mobile.in', gstNumber: '24FGHIJ5678K1Z2', address: 'CG Road, Ahmedabad, Gujarat', city: 'Ahmedabad', state: 'Gujarat', pincode: '380009' },
      { supplierName: 'Raj Mobile World', contactPerson: 'Amit Shah', phone: '+91 98210 55667', email: 'raj@mobileworld.in', gstNumber: '27WXYZA7890B1Z1', address: 'Lamington Road, Mumbai, Maharashtra', city: 'Mumbai', state: 'Maharashtra', pincode: '400007' },
      { supplierName: 'Tech India Distributors', contactPerson: 'Manish Verma', phone: '+91 98170 99001', email: 'sales@techindia.in', gstNumber: '24UVWXY3456Z1Z0', address: 'SG Highway, Ahmedabad, Gujarat', city: 'Ahmedabad', state: 'Gujarat', pincode: '380015' },
      { supplierName: 'Delhi Telecom Traders', contactPerson: 'Rakesh Gupta', phone: '+91 98140 34567', email: 'delhi@telecom.in', gstNumber: '07MNOPQ1234R1Z5', address: 'Nehru Place, New Delhi', city: 'New Delhi', state: 'Delhi', pincode: '110019' },
    ];

    const suppliers = await Supplier.create(supplierList);
    console.log(`✅ ${suppliers.length} Suppliers seeded.`);

    // 5. Seed Products (15 Curated Electronics Products)
    const productTemplates = [
      { name: 'boAt Rockerz 255 Pro+ Bluetooth Neckband', brand: 'boAt', cost: 850, price: 1299, catIdx: 0, supIdx: 0, stock: 25 },
      { name: 'boAt Airdopes 141 TWS Earbuds', brand: 'boAt', cost: 950, price: 1499, catIdx: 0, supIdx: 1, stock: 30 },
      { name: 'Realme Buds Wireless 3 Neckband', brand: 'Realme', cost: 1150, price: 1699, catIdx: 0, supIdx: 2, stock: 20 },
      { name: 'JBL C100SI Wired In-Ear Earphones', brand: 'JBL', cost: 390, price: 649, catIdx: 0, supIdx: 0, stock: 40 },
      { name: 'Portronics Adaptto 20W Fast Charger', brand: 'Portronics', cost: 280, price: 499, catIdx: 1, supIdx: 1, stock: 35 },
      { name: 'Mi 33W SonicCharge Fast Charger Combo', brand: 'Mi', cost: 720, price: 1099, catIdx: 1, supIdx: 3, stock: 22 },
      { name: 'Samsung 25W Type-C Super Fast Charger', brand: 'Samsung', cost: 890, price: 1299, catIdx: 1, supIdx: 3, stock: 18 },
      { name: 'OnePlus 65W Warp Charge Type-C Cable', brand: 'OnePlus', cost: 520, price: 849, catIdx: 1, supIdx: 2, stock: 28 },
      { name: 'Noise ColorFit Pulse 2 Smartwatch', brand: 'Noise', cost: 1100, price: 1799, catIdx: 2, supIdx: 0, stock: 16 },
      { name: 'boAt Wave Call Smartwatch', brand: 'boAt', cost: 1250, price: 1999, catIdx: 2, supIdx: 1, stock: 14 },
      { name: 'Mi 20000mAh Power Bank 3i (18W Fast)', brand: 'Mi', cost: 1450, price: 2199, catIdx: 3, supIdx: 3, stock: 15 },
      { name: 'Ambrane 10000mAh Slim Power Bank', brand: 'Ambrane', cost: 620, price: 999, catIdx: 3, supIdx: 4, stock: 20 },
      { name: 'SanDisk Ultra 64GB USB 3.0 Pendrive', brand: 'SanDisk', cost: 340, price: 549, catIdx: 4, supIdx: 4, stock: 0 }, // Out of stock
      { name: 'HP v236w 32GB USB 2.0 Metal Pendrive', brand: 'HP', cost: 250, price: 399, catIdx: 4, supIdx: 4, stock: 3 }, // Low stock warning
      { name: 'Kingston A400 512GB SATA SSD', brand: 'Kingston', cost: 1950, price: 2899, catIdx: 4, supIdx: 2, stock: 12 },
    ];

    const productsToCreate = productTemplates.map((p, idx) => ({
      productName: p.name,
      sku: `SKU-IND-${1001 + idx}`,
      barcode: `890100200${100 + idx}`,
      category: categories[p.catIdx]._id,
      supplier: suppliers[p.supIdx]._id,
      purchasePrice: p.cost,
      sellingPrice: p.price,
      stockQuantity: p.stock,
      minimumStock: 5,
      unit: 'pcs',
      description: `Authentic ${p.brand} Indian retail product with manufacturer warranty.`,
      isActive: true,
    }));

    const products = await Product.create(productsToCreate);
    console.log(`✅ ${products.length} Products seeded.`);

    // 6. Seed Purchases (15 Purchase Orders)
    console.log('📦 Seeding 15 Purchase Orders...');
    const purchasesToCreate = [];
    const now = new Date();

    for (let i = 1; i <= 15; i++) {
      const dateOffsetDays = Math.floor((15 - i) * 3);
      const purchaseDate = new Date(now.getTime() - dateOffsetDays * 24 * 60 * 60 * 1000);
      const supplierDoc = suppliers[i % suppliers.length];
      const userDoc = users[0]; // Admin

      const itemCount = 2;
      const items = [];
      let grandTotal = 0;

      for (let k = 0; k < itemCount; k++) {
        const prod = products[(i + k * 2) % products.length];
        const qty = 5 + k * 5;
        const price = prod.purchasePrice;
        const subtotal = qty * price;
        grandTotal += subtotal;

        items.push({
          product: prod._id,
          quantity: qty,
          purchasePrice: price,
          subtotal: subtotal,
        });
      }

      purchasesToCreate.push({
        invoiceNumber: `PUR-2026-${1000 + i}`,
        supplier: supplierDoc._id,
        purchasedBy: userDoc._id,
        purchaseDate,
        items,
        totalAmount: grandTotal,
        paymentStatus: i % 5 === 0 ? 'partial' : 'paid',
        notes: `Procurement replenishment from ${supplierDoc.supplierName}`,
      });
    }

    await Purchase.create(purchasesToCreate);
    console.log('✅ 15 Purchase records seeded.');

    // 7. Seed Sales (30 Customer Sales Transactions)
    console.log('🛒 Seeding 30 Customer Sales Records...');
    const salesToCreate = [];
    const paymentMethods = ['upi', 'cash', 'card', 'bank_transfer', 'upi'];
    const customerNames = [
      'Aarav Sharma', 'Ananya Patel', 'Rohan Mehta', 'Sneha Desai', 'Vikram Joshi',
      'Pooja Shah', 'Aditya Verma', 'Meera Rao', 'Suresh Kumar', 'Kavita Singh'
    ];

    for (let i = 1; i <= 30; i++) {
      const dateOffsetDays = Math.floor((30 - i) * 1.5);
      const saleDate = new Date(now.getTime() - dateOffsetDays * 24 * 60 * 60 * 1000);
      const staffUser = users[i % users.length];

      const itemCount = 1 + (i % 2);
      const items = [];
      let totalAmount = 0;

      for (let k = 0; k < itemCount; k++) {
        const prod = products[(i + k * 3) % products.length];
        const qty = 1 + (k % 2);
        const unitPrice = prod.sellingPrice;
        const subtotal = qty * unitPrice;
        const costPrice = prod.purchasePrice || 0;
        const cogs = qty * costPrice;
        totalAmount += subtotal;

        items.push({
          product: prod._id,
          productNameSnapshot: prod.productName,
          skuSnapshot: prod.sku,
          quantity: qty,
          sellingPrice: unitPrice,
          costPrice,
          costStatus: 'verified',
          subtotal,
          cogs,
          grossProfit: subtotal - cogs,
        });
      }

      const paymentMethod = paymentMethods[i % paymentMethods.length];
      const discountAmount = i % 6 === 0 ? 50 : 0;
      const taxAmount = Math.floor(totalAmount * 0.18);
      const totalCogs = items.reduce((s, it) => s + it.cogs, 0);

      salesToCreate.push({
        invoiceNumber: `INV-2026-${1000 + i}`,
        saleDate,
        customerName: customerNames[i % customerNames.length],
        customerPhone: `+91 98${Math.floor(10000000 + Math.random() * 90000000)}`,
        items,
        grossAmount: totalAmount,
        discountAmount,
        taxAmount,
        totalAmount: Math.max(0, totalAmount - discountAmount) + taxAmount,
        totalCogs,
        totalGrossProfit: Math.max(0, totalAmount - discountAmount) - totalCogs,
        hasUnverifiedCost: false,
        paymentMethod,
        paymentStatus: 'paid',
        status: 'completed',
        soldBy: staffUser._id,
      });
    }

    await Sale.create(salesToCreate);
    console.log('✅ 30 Customer Sales records seeded.');

    // 8. Seed Notifications & Activity Logs
    await Notification.create([
      { title: 'Welcome to InventIQ India', message: 'Smart Inventory System configured for Shree Electronics & Mobile Accessories.', type: 'success', priority: 'high', module: 'settings', createdBy: adminUser._id },
      { title: 'Low Stock Warning', message: 'Product HP v236w 32GB USB Metal Pendrive is running low (3 pcs left).', type: 'warning', priority: 'medium', module: 'products', createdBy: adminUser._id },
      { title: 'Out of Stock Alert', message: 'Product SanDisk Ultra 64GB USB 3.0 Pendrive is OUT OF STOCK!', type: 'error', priority: 'high', module: 'products', createdBy: adminUser._id },
    ]);

    await ActivityLog.create([
      { user: adminUser._id, action: 'SYSTEM_LOCALIZATION', module: 'settings', description: 'Localized InventIQ workspace for Indian market (INR ₹, GSTIN 24ABCDE1234F1Z5)' },
      { user: adminUser._id, action: 'OPTIMIZED_SEED_DATA', module: 'settings', description: 'Populated streamlined dataset: 15 Products, 5 Categories, 5 Suppliers, 3 Staff, 15 Purchases, and 30 Sales.' },
    ]);

    console.log('🎉 STREAMLINED SEED DATA POPULATED SUCCESSFULLY!');
    process.exit(0);
  } catch (error) {
    console.error('❌ Error seeding database:', error);
    process.exit(1);
  }
};

seedReducedData();
