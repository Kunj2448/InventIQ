/**
 * Synthetic Development & Test Fixture Specifications for InventIQ 3.0.
 *
 * STRICT SAFETY RULES:
 * - Zero real production customer, supplier, or employee data.
 * - Zero production passwords or secrets (callers supply test/dev passwords at runtime).
 * - Compatible with both current v2.0 baseline testing and upcoming v3.0 multi-tenant schemas.
 */

const SYNTHETIC_COMPANIES = {
  companyA: {
    key: 'companyA',
    companyName: 'Apex Retail Electronics',
    slug: 'apex-retail-electronics',
    city: 'Ahmedabad',
    state: 'Gujarat',
    country: 'India',
    currency: 'INR',
    currencySymbol: '₹',
    gstNumber: '24SYNTH0001A1Z1',
    invoicePrefix: 'APX-2026-',
    purchasePrefix: 'APX-PUR-2026-',
    status: 'active',
  },
  companyB: {
    key: 'companyB',
    companyName: 'Nova Gadgets Supply',
    slug: 'nova-gadgets-supply',
    city: 'Pune',
    state: 'Maharashtra',
    country: 'India',
    currency: 'INR',
    currencySymbol: '₹',
    gstNumber: '27SYNTH0002B1Z2',
    invoicePrefix: 'NOV-2026-',
    purchasePrefix: 'NOV-PUR-2026-',
    status: 'active',
  },
};

const SYNTHETIC_USERS = {
  superAdminPlaceholder: {
    fullName: 'Platform Owner (Synthetic)',
    email: 'platform.owner@inventiq-synth.test',
    platformRole: 'super_admin',
    intendedAccountType: null,
  },
  companyAAdmin: {
    fullName: 'Aarav Mehta (Synth Admin A)',
    email: 'admin.a@apex-synth.test',
    phone: '+91 90001 00001',
    companyKey: 'companyA',
    companyRole: 'company_admin',
    employeeId: 'APX-101',
  },
  companyAStaff: {
    fullName: 'Riya Joshi (Synth Staff A)',
    email: 'staff.a@apex-synth.test',
    phone: '+91 90001 00002',
    companyKey: 'companyA',
    companyRole: 'staff',
    employeeId: 'APX-102',
    permissions: ['products:read', 'categories:read', 'pos:operate', 'sales:read_own'],
  },
  companyBAdmin: {
    fullName: 'Kabir Verma (Synth Admin B)',
    email: 'admin.b@nova-synth.test',
    phone: '+91 90002 00001',
    companyKey: 'companyB',
    companyRole: 'company_admin',
    employeeId: 'NOV-101',
  },
  companyBStaff: {
    fullName: 'Meera Nair (Synth Staff B)',
    email: 'staff.b@nova-synth.test',
    phone: '+91 90002 00002',
    companyKey: 'companyB',
    companyRole: 'staff',
    employeeId: 'NOV-102',
    permissions: ['products:read', 'categories:read', 'pos:operate', 'sales:read_own'],
  },
  unconnectedStaff: {
    fullName: 'Dev Patel (Unconnected Synth)',
    email: 'unconnected.staff@inventiq-synth.test',
    phone: '+91 90003 00001',
    companyKey: null,
    companyRole: null,
    employeeId: '',
    permissions: [],
  },
};

const SYNTHETIC_CATEGORIES = {
  companyA: [
    { categoryName: 'Audio & Wireless', description: 'Synthetic audio category for Company A' },
    { categoryName: 'Power Adapters', description: 'Synthetic charger category for Company A' },
  ],
  companyB: [
    // Intentional identical categoryName across Company A & B to test company-scoped uniqueness
    { categoryName: 'Audio & Wireless', description: 'Synthetic audio category for Company B' },
    { categoryName: 'Wearable Tech', description: 'Synthetic smartwatches for Company B' },
  ],
};

const SYNTHETIC_SUPPLIERS = {
  companyA: [
    {
      supplierName: 'Synth Western Wholesale',
      contactPerson: 'Vikram Desai',
      email: 'billing@western-synth.test',
      phone: '+91 90010 10001',
      city: 'Ahmedabad',
      state: 'Gujarat',
    },
  ],
  companyB: [
    {
      supplierName: 'Synth Deccan Distributors',
      contactPerson: 'Sneha Kulkarni',
      // Intentional shared vendor email across tenants to test company-scoped supplier handling
      email: 'billing@western-synth.test',
      phone: '+91 90020 20001',
      city: 'Pune',
      state: 'Maharashtra',
    },
  ],
};

const SYNTHETIC_PRODUCTS = {
  companyA: [
    {
      productName: 'Apex Wireless Earbuds X1',
      sku: 'SYNTH-1001',
      barcode: '8900000001001',
      categoryName: 'Audio & Wireless',
      purchasePrice: 900,
      sellingPrice: 1499,
      stockQuantity: 40,
      minimumStock: 8,
      unit: 'pcs',
    },
    {
      productName: 'Apex 33W GaN Charger',
      sku: 'SYNTH-1002',
      barcode: '8900000001002',
      categoryName: 'Power Adapters',
      purchasePrice: 450,
      sellingPrice: 799,
      stockQuantity: 25,
      minimumStock: 5,
      unit: 'pcs',
    },
  ],
  companyB: [
    {
      // Intentional matching SKU & barcode across tenants to test future compound uniqueness
      productName: 'Nova Studio Buds S2',
      sku: 'SYNTH-1001',
      barcode: '8900000001001',
      categoryName: 'Audio & Wireless',
      purchasePrice: 1100,
      sellingPrice: 1899,
      stockQuantity: 30,
      minimumStock: 6,
      unit: 'pcs',
    },
    {
      productName: 'Nova Fit Band Pro',
      sku: 'NOV-2001',
      barcode: '8900000002001',
      categoryName: 'Wearable Tech',
      purchasePrice: 1300,
      sellingPrice: 2199,
      stockQuantity: 15,
      minimumStock: 4,
      unit: 'pcs',
    },
  ],
};

const SYNTHETIC_TRANSACTIONS = {
  companyA: {
    purchases: [
      {
        invoiceNumber: 'INV-2026-0001',
        sku: 'SYNTH-1001',
        quantity: 20,
        purchasePrice: 900,
        paymentStatus: 'paid',
      },
    ],
    sales: [
      {
        invoiceNumber: 'SALE-2026-0001',
        sku: 'SYNTH-1001',
        quantity: 2,
        sellingPrice: 1499,
        costPrice: 900,
        paymentMethod: 'upi',
        paymentStatus: 'paid',
      },
    ],
    inventoryMovements: [
      { type: 'purchase', sku: 'SYNTH-1001', quantityChange: 20, reason: 'Synthetic opening restock' },
      { type: 'sale', sku: 'SYNTH-1001', quantityChange: -2, reason: 'Synthetic POS sale' },
    ],
  },
  companyB: {
    purchases: [
      {
        // Intentional matching invoiceNumber across Company A & B
        invoiceNumber: 'INV-2026-0001',
        sku: 'SYNTH-1001',
        quantity: 10,
        purchasePrice: 1100,
        paymentStatus: 'partial',
        paidAmount: 5000,
      },
    ],
    sales: [
      {
        invoiceNumber: 'SALE-2026-0001',
        sku: 'NOV-2001',
        quantity: 1,
        sellingPrice: 2199,
        costPrice: 1300,
        paymentMethod: 'cash',
        paymentStatus: 'paid',
      },
    ],
    inventoryMovements: [
      { type: 'purchase', sku: 'SYNTH-1001', quantityChange: 10, reason: 'Synthetic initial stock' },
      { type: 'sale', sku: 'NOV-2001', quantityChange: -1, reason: 'Synthetic POS sale' },
    ],
  },
};

module.exports = {
  SYNTHETIC_COMPANIES,
  SYNTHETIC_USERS,
  SYNTHETIC_CATEGORIES,
  SYNTHETIC_SUPPLIERS,
  SYNTHETIC_PRODUCTS,
  SYNTHETIC_TRANSACTIONS,
};
