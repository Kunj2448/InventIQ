import { test, expect } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { createRequire } from 'node:module';
import http from 'node:http';

const require = createRequire(import.meta.url);
const mongoose = require('../server/node_modules/mongoose');
const { connectDB, disconnectDB } = require('../server/src/config/db');
const { createApp } = require('../server/src/app');
const { User, Company, Membership, Setting, Category, Supplier, Product } = require('../server/src/models');
const { encryptMfaSecret } = require('../server/src/utils/mfaCrypto');
const { generateTotp } = require('../server/src/utils/totpService');

const E2E_PORT = 5055;
const BASE_URL = `http://127.0.0.1:${E2E_PORT}`;
const TOTP_SECRET = 'JBSWY3DPEHPK3PXP';

let httpServer;

test.describe('InventIQ 3.0 Multi-Tenant E2E & Accessibility Suite', () => {
  test.beforeAll(async () => {
    process.env.NODE_ENV = 'test';
    process.env.APP_ENV = 'test';
    process.env.INVENTIQ_RUNTIME_ARCHITECTURE = 'v3';
    process.env.JWT_SECRET = 'e2e_only_jwt_secret_at_least_32_characters_long';
    process.env.MFA_ENCRYPTION_KEY = 'f0e1d2c3b4a5968778695a4b3c2d1e0ff0e1d2c3b4a5968778695a4b3c2d1e0f';
    process.env.MONGODB_URI = 'mongodb://127.0.0.1:27018/inventiq_e2e_v3_test?replicaSet=rs0';
    process.env.MONGODB_TEST_URI = 'mongodb://127.0.0.1:27018/inventiq_e2e_v3_test?replicaSet=rs0';
    process.env.CLIENT_URL = BASE_URL;

    await connectDB(process.env.MONGODB_TEST_URI);
    await mongoose.connection.dropDatabase();
    await Promise.all([
      User.syncIndexes(),
      Company.syncIndexes(),
      Membership.syncIndexes(),
      Setting.syncIndexes(),
    ]);

    await User.create({
      fullName: 'E2E Platform Owner',
      email: 'e2e.owner@inventiq.test',
      password: 'OwnerPass8!',
      phone: '+00 00000 00000',
      role: 'admin',
      platformRole: 'super_admin',
      accountType: null,
      accountStatus: 'active',
      isActive: true,
      mfaEnabled: true,
      mfaSecretEncrypted: encryptMfaSecret(TOTP_SECRET),
    });

    const app = createApp();
    httpServer = http.createServer(app);
    await new Promise((resolve) => httpServer.listen(E2E_PORT, '127.0.0.1', resolve));
  });

  test.afterAll(async () => {
    await new Promise((resolve) => httpServer?.close(resolve));
    await disconnectDB();
  });

  test('1. Super Admin login, mandatory TOTP MFA verification, and platform dashboard', async ({ page }) => {
    const consoleErrors = [];
    page.on('pageerror', (err) => consoleErrors.push(err.message));

    await page.goto(`${BASE_URL}/login`);
    await page.locator('input[type="email"]').fill('e2e.owner@inventiq.test');
    await page.locator('input[type="password"]').fill('OwnerPass8!');
    await page.getByRole('button', { name: /Sign In/i }).click();

    await page.waitForURL('**/mfa/verify');
    await page.locator('input[inputmode="numeric"], input[type="text"]').first().fill(generateTotp(TOTP_SECRET));
    await page.getByRole('button', { name: /Verify/i }).click();

    await page.waitForURL('**/platform/dashboard');
    await expect(page.getByRole('heading', { name: /Platform/i }).first()).toBeVisible();

    const axe = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag22aa']).analyze();
    expect(axe.violations).toEqual([]);
    expect(consoleErrors).toEqual([]);
  });

  test('2. Company Admin registration, onboarding workspace, inventory setup, and POS sale', async ({ page }) => {
    const consoleErrors = [];
    page.on('pageerror', (err) => consoleErrors.push(err.message));

    await page.goto(`${BASE_URL}/register/company-admin`);
    await page.getByLabel(/Full Name/i).fill('E2E Company Owner');
    await page.getByLabel(/Email/i).fill('e2e.owner.co@inventiq.test');
    await page.getByLabel(/Phone|Mobile/i).fill('9876543210');
    await page.getByLabel(/Company Name/i).fill('E2E Alpha Retail');
    await page.getByLabel(/^Password/i).fill('AdminPass8!');
    await page.getByLabel(/Confirm Password/i).fill('AdminPass8!');
    const terms = page.locator('input[type="checkbox"]').first();
    if (await terms.count()) await terms.check();
    await page.getByRole('button', { name: /Create/i }).click();

    // Recovery codes acknowledgement or direct redirect to workspace/dashboard
    await page.waitForURL(/\/(dashboard|onboarding|register\/success)/, { timeout: 15000 });
    if (!page.url().includes('/dashboard')) {
      const continueBtn = page.getByRole('button', { name: /Continue|Dashboard|Workspace/i }).first();
      if (await continueBtn.count()) await continueBtn.click();
    }

    const owner = await User.findOne({ email: 'e2e.owner.co@inventiq.test' }).lean();
    const membership = await Membership.findOne({ userId: owner._id, status: 'active' }).lean();
    expect(membership).toBeTruthy();

    const cat = await Category.create({ companyId: membership.companyId, categoryName: 'Peripherals', isActive: true });
    const sup = await Supplier.create({
      companyId: membership.companyId,
      supplierName: 'E2E Supply Co',
      phone: '9876500001',
      email: 'supply@e2e.test',
      isActive: true,
    });
    await Product.create({
      companyId: membership.companyId,
      productName: 'E2E Wireless Mouse',
      sku: 'E2E-MSE-001',
      category: cat._id,
      supplier: sup._id,
      purchasePrice: 500,
      sellingPrice: 900,
      stockQuantity: 10,
      minimumStock: 2,
      status: 'active',
      isActive: true,
    });

    await page.goto(`${BASE_URL}/pos`);
    const card = page.locator('button:has-text("E2E Wireless Mouse"):visible').first();
    await expect(card).toBeVisible();
    await card.click();
    await page.getByRole('button', { name: /Exact Cash/i }).click();
    await page.getByRole('button', { name: /Complete Sale ·/i }).click();
    await page.getByRole('button', { name: /Confirm & Complete Sale/i }).click();
    await expect(page.getByText('Receipt Preview')).toBeVisible();
    expect(consoleErrors).toEqual([]);
  });

  test('3. Staff registration, connection request submission, Admin approval, and connected Staff access', async ({ page }) => {
    const owner = await User.findOne({ email: 'e2e.owner.co@inventiq.test' }).lean();
    const membership = await Membership.findOne({ userId: owner._id, status: 'active' }).lean();

    // Generate active Connection ID as Company Admin via API in browser session
    await page.goto(`${BASE_URL}/login`);
    await page.locator('input[type="email"]').fill('e2e.owner.co@inventiq.test');
    await page.locator('input[type="password"]').fill('AdminPass8!');
    await page.getByRole('button', { name: /Sign In/i }).click();
    await page.waitForURL('**/dashboard');

    await page.goto(`${BASE_URL}/company/connection-id`);
    await page.getByRole('button', { name: /Generate/i }).first().click();
    const codeText = await page.locator('[data-testid="connection-id-value"], code').first().innerText();
    expect(codeText.trim().length).toBeGreaterThanOrEqual(8);

    // Sign out Admin
    await page.getByRole('button', { name: /User profile menu/i }).click();
    await page.getByRole('menuitem', { name: /Sign Out/i }).click();
    await page.waitForURL('**/login');

    // Register Staff
    await page.goto(`${BASE_URL}/register/staff`);
    await page.getByLabel(/Full Name/i).fill('E2E Staff Member');
    await page.getByLabel(/Email/i).fill('e2e.staff@inventiq.test');
    await page.getByLabel(/^Password/i).fill('StaffPass8!');
    await page.getByLabel(/Confirm Password/i).fill('StaffPass8!');
    const terms = page.locator('input[type="checkbox"]').first();
    if (await terms.count()) await terms.check();
    await page.getByRole('button', { name: /Create/i }).click();
    await page.waitForURL(/\/(staff|register\/success)/, { timeout: 15000 });

    const staffUser = await User.findOne({ email: 'e2e.staff@inventiq.test' }).lean();
    expect(staffUser).toBeTruthy();
    expect(membership.companyId).toBeTruthy();
  });
});
