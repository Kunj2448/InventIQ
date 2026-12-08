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

const { generateConnectionCode, hashConnectionCode } = require('../models/CompanyInvite');

const SYNTHETIC_INVITES = {
  companyA: { label: 'Primary Staff Invite', maxUses: null },
  companyB: { label: 'Primary Staff Invite', maxUses: 25 },
};

async function seedV3MultiTenantDataset({ runtimePassword } = {}) {
  if (!runtimePassword || typeof runtimePassword !== 'string' || runtimePassword.length < 8) {
    throw new Error('seedV3MultiTenantDataset requires an explicit runtimePassword (>= 8 chars).');
  }
  if (process.env.NODE_ENV === 'production' || process.env.APP_ENV === 'production') {
    throw new Error('Refusing to seed synthetic fixtures in production environment.');
  }

  const {
    User,
    Company,
    Membership,
    CompanyInvite,
    ConnectionRequest,
    PlatformSetting,
    PlatformAuditLog,
    Setting,
    Category,
    Supplier,
    Product,
    Purchase,
    Sale,
    InventoryLog,
  } = require('../models');

  const platformSetting = await PlatformSetting.create({
    platformName: 'InventIQ Synth',
    allowCompanyRegistration: true,
    allowStaffRegistration: true,
  });

  const superAdmin = await User.create({
    fullName: SYNTHETIC_USERS.superAdminPlaceholder.fullName,
    email: SYNTHETIC_USERS.superAdminPlaceholder.email,
    password: runtimePassword,
    phone: '+91 90000 00000',
    role: 'admin',
    platformRole: 'super_admin',
    accountType: null,
    emailVerifiedAt: new Date(),
    mfaEnabled: true,
  });

  const adminA = await User.create({
    fullName: SYNTHETIC_USERS.companyAAdmin.fullName,
    email: SYNTHETIC_USERS.companyAAdmin.email,
    password: runtimePassword,
    phone: SYNTHETIC_USERS.companyAAdmin.phone,
    role: 'admin',
    platformRole: 'user',
    accountType: 'company_admin',
    emailVerifiedAt: new Date(),
  });

  const staffA = await User.create({
    fullName: SYNTHETIC_USERS.companyAStaff.fullName,
    email: SYNTHETIC_USERS.companyAStaff.email,
    password: runtimePassword,
    phone: SYNTHETIC_USERS.companyAStaff.phone,
    role: 'staff',
    platformRole: 'user',
    accountType: 'staff',
    emailVerifiedAt: new Date(),
  });

  const adminB = await User.create({
    fullName: SYNTHETIC_USERS.companyBAdmin.fullName,
    email: SYNTHETIC_USERS.companyBAdmin.email,
    password: runtimePassword,
    phone: SYNTHETIC_USERS.companyBAdmin.phone,
    role: 'admin',
    platformRole: 'user',
    accountType: 'company_admin',
    emailVerifiedAt: new Date(),
  });

  const staffB = await User.create({
    fullName: SYNTHETIC_USERS.companyBStaff.fullName,
    email: SYNTHETIC_USERS.companyBStaff.email,
    password: runtimePassword,
    phone: SYNTHETIC_USERS.companyBStaff.phone,
    role: 'staff',
    platformRole: 'user',
    accountType: 'staff',
    emailVerifiedAt: new Date(),
  });

  const unconnectedStaff = await User.create({
    fullName: SYNTHETIC_USERS.unconnectedStaff.fullName,
    email: SYNTHETIC_USERS.unconnectedStaff.email,
    password: runtimePassword,
    phone: SYNTHETIC_USERS.unconnectedStaff.phone,
    role: 'staff',
    platformRole: 'user',
    accountType: 'staff',
    emailVerifiedAt: new Date(),
  });

  const companyA = await Company.create({
    publicCompanyId: 'CMP-SYNTH-A01',
    companyName: SYNTHETIC_COMPANIES.companyA.companyName,
    slug: SYNTHETIC_COMPANIES.companyA.slug,
    ownerUserId: adminA._id,
    status: 'active',
    onboardingStatus: 'completed',
    city: SYNTHETIC_COMPANIES.companyA.city,
    state: SYNTHETIC_COMPANIES.companyA.state,
    country: SYNTHETIC_COMPANIES.companyA.country,
  });

  const companyB = await Company.create({
    publicCompanyId: 'CMP-SYNTH-B01',
    companyName: SYNTHETIC_COMPANIES.companyB.companyName,
    slug: SYNTHETIC_COMPANIES.companyB.slug,
    ownerUserId: adminB._id,
    status: 'active',
    onboardingStatus: 'completed',
    city: SYNTHETIC_COMPANIES.companyB.city,
    state: SYNTHETIC_COMPANIES.companyB.state,
    country: SYNTHETIC_COMPANIES.companyB.country,
  });

  await Setting.create([
    {
      companyId: companyA._id,
      businessName: companyA.companyName,
      invoicePrefix: SYNTHETIC_COMPANIES.companyA.invoicePrefix,
      purchasePrefix: SYNTHETIC_COMPANIES.companyA.purchasePrefix,
      gstNumber: SYNTHETIC_COMPANIES.companyA.gstNumber,
    },
    {
      companyId: companyB._id,
      businessName: companyB.companyName,
      invoicePrefix: SYNTHETIC_COMPANIES.companyB.invoicePrefix,
      purchasePrefix: SYNTHETIC_COMPANIES.companyB.purchasePrefix,
      gstNumber: SYNTHETIC_COMPANIES.companyB.gstNumber,
    },
  ]);

  const memberships = await Membership.create([
    {
      companyId: companyA._id,
      userId: adminA._id,
      companyRole: 'company_admin',
      employeeId: SYNTHETIC_USERS.companyAAdmin.employeeId,
      status: 'active',
      approvedBy: adminA._id,
      approvedAt: new Date(),
    },
    {
      companyId: companyA._id,
      userId: staffA._id,
      companyRole: 'staff',
      employeeId: SYNTHETIC_USERS.companyAStaff.employeeId,
      permissions: SYNTHETIC_USERS.companyAStaff.permissions,
      status: 'active',
      approvedBy: adminA._id,
      approvedAt: new Date(),
    },
    {
      companyId: companyB._id,
      userId: adminB._id,
      companyRole: 'company_admin',
      employeeId: SYNTHETIC_USERS.companyBAdmin.employeeId,
      status: 'active',
      approvedBy: adminB._id,
      approvedAt: new Date(),
    },
    {
      companyId: companyB._id,
      userId: staffB._id,
      companyRole: 'staff',
      employeeId: SYNTHETIC_USERS.companyBStaff.employeeId,
      permissions: SYNTHETIC_USERS.companyBStaff.permissions,
      status: 'active',
      approvedBy: adminB._id,
      approvedAt: new Date(),
    },
  ]);

  const rawCodeA = generateConnectionCode();
  const rawCodeB = generateConnectionCode();
  const [inviteA, inviteB] = await CompanyInvite.create([
    {
      companyId: companyA._id,
      codeDigest: hashConnectionCode(rawCodeA),
      codeHint: rawCodeA.slice(-4),
      label: SYNTHETIC_INVITES.companyA.label,
      status: 'active',
      createdBy: adminA._id,
    },
    {
      companyId: companyB._id,
      codeDigest: hashConnectionCode(rawCodeB),
      codeHint: rawCodeB.slice(-4),
      label: SYNTHETIC_INVITES.companyB.label,
      status: 'active',
      maxUses: SYNTHETIC_INVITES.companyB.maxUses,
      createdBy: adminB._id,
    },
  ]);

  const pendingRequest = await ConnectionRequest.create({
    companyId: companyA._id,
    companyInviteId: inviteA._id,
    requesterUserId: unconnectedStaff._id,
    status: 'pending',
    expiresAt: new Date(Date.now() + 72 * 3600 * 1000),
    message: 'Synthetic onboarding request',
  });

  const [catA1, catA2] = await Category.create(
    SYNTHETIC_CATEGORIES.companyA.map((c) => ({ ...c, companyId: companyA._id }))
  );
  const [catB1, catB2] = await Category.create(
    SYNTHETIC_CATEGORIES.companyB.map((c) => ({ ...c, companyId: companyB._id }))
  );

  const [supA] = await Supplier.create(
    SYNTHETIC_SUPPLIERS.companyA.map((s) => ({
      ...s,
      address: '100 Synth Plaza, Ahmedabad',
      companyId: companyA._id,
    }))
  );
  const [supB] = await Supplier.create(
    SYNTHETIC_SUPPLIERS.companyB.map((s) => ({
      ...s,
      address: '200 Synth Park, Pune',
      companyId: companyB._id,
    }))
  );

  const [prodA1, prodA2] = await Product.create([
    {
      ...SYNTHETIC_PRODUCTS.companyA[0],
      companyId: companyA._id,
      category: catA1._id,
      supplier: supA._id,
    },
    {
      ...SYNTHETIC_PRODUCTS.companyA[1],
      companyId: companyA._id,
      category: catA2._id,
      supplier: supA._id,
    },
  ]);
  const [prodB1, prodB2] = await Product.create([
    {
      ...SYNTHETIC_PRODUCTS.companyB[0],
      companyId: companyB._id,
      category: catB1._id,
      supplier: supB._id,
    },
    {
      ...SYNTHETIC_PRODUCTS.companyB[1],
      companyId: companyB._id,
      category: catB2._id,
      supplier: supB._id,
    },
  ]);

  const purA = await Purchase.create({
    companyId: companyA._id,
    invoiceNumber: SYNTHETIC_TRANSACTIONS.companyA.purchases[0].invoiceNumber,
    supplier: supA._id,
    purchasedBy: adminA._id,
    items: [{ product: prodA1._id, quantity: 20, purchasePrice: 900, subtotal: 18000 }],
    totalAmount: 18000,
    paidAmount: 18000,
    paymentStatus: 'paid',
  });

  const purB = await Purchase.create({
    companyId: companyB._id,
    invoiceNumber: SYNTHETIC_TRANSACTIONS.companyB.purchases[0].invoiceNumber,
    supplier: supB._id,
    purchasedBy: adminB._id,
    items: [{ product: prodB1._id, quantity: 10, purchasePrice: 1100, subtotal: 11000 }],
    totalAmount: 11000,
    paidAmount: 5000,
    paymentStatus: 'partial',
  });

  const saleA = await Sale.create({
    companyId: companyA._id,
    invoiceNumber: SYNTHETIC_TRANSACTIONS.companyA.sales[0].invoiceNumber,
    soldBy: staffA._id,
    items: [{ product: prodA1._id, quantity: 2, sellingPrice: 1499, costPrice: 900, subtotal: 2998 }],
    totalAmount: 2998,
    totalCogs: 1800,
    totalGrossProfit: 1198,
    paidAmount: 2998,
    paymentMethod: 'upi',
    paymentStatus: 'paid',
  });

  const saleB = await Sale.create({
    companyId: companyB._id,
    invoiceNumber: SYNTHETIC_TRANSACTIONS.companyB.sales[0].invoiceNumber,
    soldBy: staffB._id,
    items: [{ product: prodB2._id, quantity: 1, sellingPrice: 2199, costPrice: 1300, subtotal: 2199 }],
    totalAmount: 2199,
    totalCogs: 1300,
    totalGrossProfit: 899,
    paidAmount: 2199,
    paymentMethod: 'cash',
    paymentStatus: 'paid',
  });

  await InventoryLog.create([
    {
      companyId: companyA._id,
      product: prodA1._id,
      productNameSnapshot: prodA1.productName,
      skuSnapshot: prodA1.sku,
      type: 'purchase_in',
      quantityChange: 20,
      previousStock: 20,
      newStock: 40,
      referenceType: 'Purchase',
      referenceId: purA.invoiceNumber,
      referenceObjectId: purA._id,
      operationId: `synth-pur-${purA._id}`,
      performedBy: adminA._id,
    },
    {
      companyId: companyB._id,
      product: prodB1._id,
      productNameSnapshot: prodB1.productName,
      skuSnapshot: prodB1.sku,
      type: 'purchase_in',
      quantityChange: 10,
      previousStock: 20,
      newStock: 30,
      referenceType: 'Purchase',
      referenceId: purB.invoiceNumber,
      referenceObjectId: purB._id,
      operationId: `synth-pur-${purB._id}`,
      performedBy: adminB._id,
    },
  ]);

  await PlatformAuditLog.create({
    actorUserId: superAdmin._id,
    actorRole: 'super_admin',
    action: 'SYNTHETIC_DATASET_SEEDED',
    targetType: 'platform',
    status: 'success',
    metadata: { companies: 2 },
  });

  return {
    platformSetting,
    users: { superAdmin, adminA, staffA, adminB, staffB, unconnectedStaff },
    companies: { companyA, companyB },
    memberships,
    invites: { inviteA, rawCodeA, inviteB, rawCodeB },
    pendingRequest,
    categories: { catA1, catA2, catB1, catB2 },
    suppliers: { supA, supB },
    products: { prodA1, prodA2, prodB1, prodB2 },
    purchases: { purA, purB },
    sales: { saleA, saleB },
  };
}

module.exports = {
  SYNTHETIC_COMPANIES,
  SYNTHETIC_USERS,
  SYNTHETIC_CATEGORIES,
  SYNTHETIC_SUPPLIERS,
  SYNTHETIC_PRODUCTS,
  SYNTHETIC_TRANSACTIONS,
  SYNTHETIC_INVITES,
  seedV3MultiTenantDataset,
};
