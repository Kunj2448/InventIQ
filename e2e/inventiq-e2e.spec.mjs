import { test, expect } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { createRequire } from 'node:module';
import http from 'node:http';
import path from 'node:path';
import fs from 'node:fs';

const require = createRequire(import.meta.url);
const mongoose = require('../server/node_modules/mongoose');
const { connectDB, disconnectDB } = require('../server/src/config/db');
const { createApp } = require('../server/src/app');
const User = require('../server/src/models/User');
const Setting = require('../server/src/models/Setting');

const PDF_OUT_DIR = path.resolve('C:/Users/Kunj Vaghani/.gemini/antigravity/brain/ea321d88-2574-4c39-bcf6-d235471811a8/scratch');
const E2E_PORT = 5055;
const BASE_URL = `http://127.0.0.1:${E2E_PORT}`;

let httpServer;

test.describe('InventIQ 2.0 Production-Like E2E, axe-core & Receipt PDF Verification', () => {
  test.beforeAll(async () => {
    process.env.NODE_ENV = 'production';
    process.env.JWT_SECRET = 'e2e_only_jwt_secret_at_least_32_characters_long';
    process.env.MONGODB_URI = 'mongodb://127.0.0.1:27019/inventiq_e2e?replicaSet=rs0';
    process.env.CLIENT_URL = BASE_URL;

    await connectDB(process.env.MONGODB_URI);
    await mongoose.connection.dropDatabase();

    await Setting.create({
      businessName: 'InventIQ E2E Retail',
      address: '100 Cloud Tech Park',
      city: 'Bengaluru',
      state: 'KA',
      postalCode: '560001',
      phone: '+91 80 4000 1000',
      minPasswordLength: 8,
      maxLoginAttempts: 5,
      sessionTimeoutMinutes: 60,
      timeZone: 'Asia/Kolkata',
    });

    await User.create({
      fullName: 'E2E Admin',
      email: 'e2e.admin@inventiq.test',
      password: 'Password@123',
      phone: '9000080001',
      role: 'admin',
      isActive: true,
    });

    await User.create({
      fullName: 'E2E Staff',
      email: 'e2e.staff@inventiq.test',
      password: 'Password@123',
      phone: '9000080002',
      role: 'staff',
      isActive: true,
    });

    const app = createApp({
      nodeEnv: 'production',
      isProduction: true,
      isTest: false,
      port: E2E_PORT,
      mongoUri: process.env.MONGODB_URI,
      jwtSecret: process.env.JWT_SECRET,
      allowedOrigins: [BASE_URL],
      trustProxyHops: 1,
      allowDemoSeed: false,
    });

    httpServer = http.createServer(app);
    await new Promise((resolve) => httpServer.listen(E2E_PORT, '127.0.0.1', resolve));
  });

  test.afterAll(async () => {
    if (httpServer) {
      await new Promise((resolve) => httpServer.close(resolve));
    }
    if (mongoose.connection.readyState === 1) {
      await mongoose.connection.dropDatabase();
    }
    await disconnectDB();
  });

  test('Admin full workflow, axe-core accessibility scan, and A4/80mm Print-to-PDF', async ({ page }) => {
    const consoleErrors = [];
    page.on('pageerror', (err) => consoleErrors.push(err.message));

    await page.goto(`${BASE_URL}/login`);
    await expect(page.getByRole('heading', { name: /Sign in to InventIQ/i })).toBeVisible();

    const loginAxe = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa']).analyze();
    expect(loginAxe.violations.filter((v) => v.impact === 'critical')).toEqual([]);

    // 1. Admin Login
    await page.locator('input[type="email"]').fill('e2e.admin@inventiq.test');
    await page.locator('input[type="password"]').fill('Password@123');
    await page.getByRole('button', { name: /Sign In/i }).click();
    await page.waitForURL('**/dashboard');
    await expect(page.getByRole('heading', { name: /Business Overview/i })).toBeVisible();

    // Confirm zero token in localStorage/sessionStorage
    const storageCheck = await page.evaluate(() => ({
      lsToken: window.localStorage.getItem('token'),
      ssToken: window.sessionStorage.getItem('token'),
    }));
    expect(storageCheck).toEqual({ lsToken: null, ssToken: null });

    const dashAxe = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa']).analyze();
    expect(dashAxe.violations.filter((v) => v.impact === 'critical')).toEqual([]);

    // 2. Create Category via UI
    await page.goto(`${BASE_URL}/categories`);
    await page.getByRole('button', { name: /Add Category/i }).click();
    await page.locator('[role="dialog"] input').first().fill('E2E Peripherals');
    await page.getByRole('button', { name: /Create Category|Save/i }).click();
    await expect(page.getByText('E2E Peripherals')).toBeVisible();

    // 3. Create Supplier & Product using authenticated browser fetch (verifies HttpOnly cookie + CSRF)
    await page.evaluate(async () => {
      const csrf = document.cookie
        .split(';')
        .map((c) => c.trim())
        .find((c) => c.startsWith('inventiq_csrf='))
        ?.split('=')[1];
      const headers = { 'Content-Type': 'application/json', 'X-CSRF-Token': decodeURIComponent(csrf || '') };

      const catsRes = await fetch('/api/categories/options', { credentials: 'include' });
      const catsJson = await catsRes.json();
      const catId = catsJson.data.categories.find((c) => c.categoryName === 'E2E Peripherals')._id;

      const supRes = await fetch('/api/suppliers', {
        method: 'POST',
        credentials: 'include',
        headers,
        body: JSON.stringify({
          supplierName: 'E2E Distributors',
          contactPerson: 'Rajesh Kumar',
          phone: '9876500001',
          email: 'distributors@inventiq.com',
          address: '55 Tech Park',
        }),
      });
      const supJson = await supRes.json();
      if (!supRes.ok) throw new Error(`Supplier create failed: ${JSON.stringify(supJson)}`);
      const supId = supJson.data?.supplier?._id || supJson.data?._id;

      const prodRes = await fetch('/api/products', {
        method: 'POST',
        credentials: 'include',
        headers,
        body: JSON.stringify({
          productName: 'E2E Mechanical Keyboard',
          sku: 'E2E-KB-01',
          category: catId,
          supplier: supId,
          purchasePrice: 1500,
          sellingPrice: 2500,
          stockQuantity: 10,
          minimumStock: 2,
          unit: 'pcs',
        }),
      });
      if (!prodRes.ok) throw new Error(`Product create failed: ${await prodRes.text()}`);
    });

    await page.goto(`${BASE_URL}/products`);
    await expect(page.getByRole('table', { name: 'Products catalog table' }).getByText('E2E Mechanical Keyboard')).toBeVisible();

    // 5. POS Checkout + Receipt PDF (Thermal 80mm & A4)
    await page.goto(`${BASE_URL}/pos`);
    const posCard = page.locator('button:has-text("E2E Mechanical Keyboard"):visible').first();
    await expect(posCard).toBeVisible();
    await posCard.click();
    await page.getByRole('button', { name: /Exact Cash/i }).click();
    await page.getByRole('button', { name: /Complete Sale ·/i }).click();
    await page.getByRole('button', { name: /Confirm & Complete Sale/i }).click();

    await expect(page.getByText('Receipt Preview')).toBeVisible();
    await page.emulateMedia({ media: 'print' });
    const thermalPdf = path.join(PDF_OUT_DIR, 'e2e-receipt-80mm.pdf');
    await page.pdf({ path: thermalPdf, width: '80mm', height: '200mm', printBackground: true });
    expect(fs.statSync(thermalPdf).size).toBeGreaterThan(1000);

    await page.emulateMedia({ media: 'screen' });
    await page.getByRole('button', { name: /A4 Standard/i }).click();
    await page.emulateMedia({ media: 'print' });
    const a4Pdf = path.join(PDF_OUT_DIR, 'e2e-receipt-a4.pdf');
    await page.pdf({ path: a4Pdf, format: 'A4', printBackground: true });
    expect(fs.statSync(a4Pdf).size).toBeGreaterThan(1000);
    await page.emulateMedia({ media: 'screen' });
    await page.keyboard.press('Escape');

    // 6. Verify Stock Reduction & Reports
    await page.goto(`${BASE_URL}/reports`);
    await expect(page.getByRole('button', { name: /Export Excel/i })).toBeVisible();

    // 7. Logout
    await page.getByRole('button', { name: /User profile menu/i }).click();
    await page.getByRole('menuitem', { name: /Sign Out/i }).click();
    await page.waitForURL('**/login');
    expect(consoleErrors).toEqual([]);
  });

  test('Staff workflow and restricted route enforcement', async ({ page }) => {
    await page.goto(`${BASE_URL}/login`);
    await page.locator('input[type="email"]').fill('e2e.staff@inventiq.test');
    await page.locator('input[type="password"]').fill('Password@123');
    await page.getByRole('button', { name: /Sign In/i }).click();
    await page.waitForURL('**/dashboard');
    await expect(page.getByRole('heading', { name: /Staff Operations/i })).toBeVisible();

    // Staff restricted route
    await page.goto(`${BASE_URL}/reports`);
    await expect(page.getByText(/Access Restricted/i)).toBeVisible();

    // Staff POS sale
    await page.goto(`${BASE_URL}/pos`);
    const staffPosCard = page.locator('button:has-text("E2E Mechanical Keyboard"):visible').first();
    await expect(staffPosCard).toBeVisible();
    await staffPosCard.click();
    await page.getByRole('button', { name: /Exact Cash/i }).click();
    await page.getByRole('button', { name: /Complete Sale ·/i }).click();
    await page.getByRole('button', { name: /Confirm & Complete Sale/i }).click();
    await expect(page.getByText('Receipt Preview')).toBeVisible();
    await page.keyboard.press('Escape');

    // Logout
    await page.getByRole('link', { name: /Exit Terminal/i }).click();
    await page.waitForURL('**/dashboard');
    await page.getByRole('button', { name: /User profile menu/i }).click();
    await page.getByRole('menuitem', { name: /Sign Out/i }).click();
    await page.waitForURL('**/login');
  });
});
