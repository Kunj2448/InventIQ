import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import '@testing-library/jest-dom/vitest';
import { MemoryRouter } from 'react-router-dom';
import { ThemeProvider } from '@/context/ThemeContext';
import { POSPage } from '@/pages/pos/POSPage';
import { SalesPage } from '@/pages/sales/SalesPage';
import { PurchasesPage } from '@/pages/purchases/PurchasesPage';
import productService from '@/services/productService';
import categoryService from '@/services/categoryService';
import saleService from '@/services/saleService';
import purchaseService from '@/services/purchaseService';
import supplierService from '@/services/supplierService';
import settingService from '@/services/settingService';

const mockUseAuth = vi.fn();
const mockShowToast = vi.fn();

vi.mock('@/context/AuthContext', () => ({
  useAuth: () => mockUseAuth(),
}));

vi.mock('@/context/ToastContext', () => ({
  useToast: () => ({ showToast: mockShowToast }),
}));

vi.mock('@/services/productService', () => {
  const api = { getProducts: vi.fn() };
  return { productService: api, default: api };
});

vi.mock('@/services/categoryService', () => {
  const api = { getCategoryOptions: vi.fn() };
  return { categoryService: api, default: api };
});

vi.mock('@/services/supplierService', () => {
  const api = { getSupplierOptions: vi.fn() };
  return { supplierService: api, default: api };
});

vi.mock('@/services/saleService', () => {
  const api = {
    getSales: vi.fn(),
    getSaleById: vi.fn(),
    createSale: vi.fn(),
    recordPayment: vi.fn(),
    cancelSale: vi.fn(),
    exportCsv: vi.fn(),
  };
  return { saleService: api, default: api };
});

vi.mock('@/services/purchaseService', () => {
  const api = {
    getPurchases: vi.fn(),
    getPurchaseById: vi.fn(),
    createPurchase: vi.fn(),
    recordPayment: vi.fn(),
    cancelPurchase: vi.fn(),
    exportCsv: vi.fn(),
  };
  return { purchaseService: api, default: api };
});

vi.mock('@/services/settingService', () => {
  const api = { getSettings: vi.fn() };
  return { settingService: api, default: api };
});

const sellableProduct = {
  _id: 'p-pos-1',
  productName: 'Samsung 25W Charger',
  sku: 'SAM-25W',
  barcode: '8901234500001',
  category: { _id: 'cat-1', categoryName: 'Chargers' },
  sellingPrice: 1200,
  stockQuantity: 4,
  minimumStock: 2,
  unit: 'pcs',
  status: 'active',
  isActive: true,
};

describe('Phase 10: POS, Sales & Purchases Frontend Workspaces', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockUseAuth.mockReturnValue({
      user: { fullName: 'Kunj Vaghani', role: 'admin' },
      isAdmin: true,
      isStaff: false,
    });
    categoryService.getCategoryOptions.mockResolvedValue({ success: true, data: { categories: [] } });
    supplierService.getSupplierOptions.mockResolvedValue({ success: true, data: { suppliers: [] } });
    settingService.getSettings.mockResolvedValue({
      success: true,
      data: { settings: { businessName: 'Shree Electronics' } },
    });
  });

  it('POSPage supports barcode scan, cart management, checkout confirmation, and receipt preview', async () => {
    productService.getProducts.mockResolvedValue({
      success: true,
      data: { products: [sellableProduct] },
    });
    saleService.createSale.mockResolvedValue({
      success: true,
      data: {
        sale: {
          _id: 'sale-1',
          invoiceNumber: 'INV-1001',
          totalAmount: 2400,
          paidAmount: 2400,
          changeDue: 100,
          paymentMethod: 'cash',
          paymentStatus: 'paid',
          saleDate: '2026-12-04T10:00:00.000Z',
          items: [
            {
              productNameSnapshot: 'Samsung 25W Charger',
              quantity: 2,
              unitSnapshot: 'pcs',
              sellingPrice: 1200,
              subtotal: 2400,
            },
          ],
        },
      },
    });

    render(
      <ThemeProvider>
        <MemoryRouter>
          <POSPage />
        </MemoryRouter>
      </ThemeProvider>
    );

    await waitFor(() => {
      expect(screen.getByText('Samsung 25W Charger')).toBeInTheDocument();
    });

    // Scan exact barcode
    const barcodeInput = screen.getAllByLabelText('Scan barcode')[0];
    fireEvent.change(barcodeInput, { target: { value: '8901234500001' } });
    fireEvent.submit(barcodeInput.closest('form'));

    await waitFor(() => {
      expect(screen.getAllByText(/1 item · 1 unit/i).length).toBeGreaterThan(0);
    });

    // Increment quantity to 2
    fireEvent.click(screen.getByLabelText('Increase quantity of Samsung 25W Charger'));
    expect(screen.getAllByText(/1 item · 2 units/i).length).toBeGreaterThan(0);

    // Switch POS catalog between grid and list views
    const listBtn = screen.getByRole('button', { name: 'List' });
    fireEvent.click(listBtn);
    expect(listBtn).toHaveAttribute('aria-pressed', 'true');

    // Open mobile cart sheet via persistent bottom bar button and close it
    fireEvent.click(screen.getByRole('button', { name: /View Cart/i }));
    fireEvent.click(screen.getByLabelText('Close panel'));

    // Enter cash tendered 2500 -> change due 100
    fireEvent.change(screen.getByLabelText(/Cash Tendered/i), { target: { value: '2500' } });
    expect(screen.getByText('Change Due')).toBeInTheDocument();

    // Open checkout confirmation & complete sale
    fireEvent.click(screen.getByRole('button', { name: /Complete Sale/i }));
    expect(screen.getByText('Confirm Sale Checkout')).toBeInTheDocument();

    saleService.getSaleById = vi.fn().mockResolvedValue({
      success: true,
      data: {
        sale: {
          _id: 'sale-1',
          invoiceNumber: 'INV-1001',
          totalAmount: 2400,
          paidAmount: 2400,
          changeDue: 100,
          paymentMethod: 'cash',
          paymentStatus: 'paid',
          saleDate: '2026-12-04T10:00:00.000Z',
          items: [
            {
              productNameSnapshot: 'Samsung 25W Charger',
              quantity: 2,
              unitSnapshot: 'pcs',
              sellingPrice: 1200,
              subtotal: 2400,
            },
          ],
        },
      },
    });

    fireEvent.click(screen.getByRole('button', { name: /Confirm & Complete Sale/i }));
    await waitFor(() => {
      expect(screen.getByText(/INV-1001/i)).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole('button', { name: /View \/ Print Receipt/i }));
    expect(await screen.findByText('Receipt Preview')).toBeInTheDocument();
  });

  it('SalesPage renders summary cards, table, SaleDetailsDrawer, and enforces Staff view restrictions', async () => {
    const sampleSale = {
      _id: 'sale-99',
      invoiceNumber: 'INV-9901',
      customerName: 'Amit',
      saleDate: '2026-12-04T09:00:00.000Z',
      soldBy: { fullName: 'Priya Patel' },
      items: [{ productNameSnapshot: 'Charger', quantity: 1, sellingPrice: 500, subtotal: 500 }],
      totalAmount: 500,
      paidAmount: 500,
      paymentMethod: 'upi',
      paymentStatus: 'paid',
      status: 'completed',
    };

    saleService.getSales.mockResolvedValue({
      success: true,
      data: {
        sales: [sampleSale],
        summary: {
          todaySalesCount: 1,
          todaySalesAmount: 500,
          periodNetSales: 500,
          completedCount: 1,
          collectedAmount: 500,
          outstandingAmount: 0,
        },
        pagination: { total: 1, page: 1, pages: 1, limit: 10 },
      },
    });
    saleService.getSaleById.mockResolvedValue({ success: true, data: { sale: sampleSale } });

    mockUseAuth.mockReturnValue({
      user: { fullName: 'Priya Patel', role: 'staff' },
      isAdmin: false,
      isStaff: true,
    });

    render(
      <MemoryRouter>
        <SalesPage />
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByText('INV-9901')).toBeInTheDocument();
    });
    expect(screen.queryByText('Outstanding Receivables')).not.toBeInTheDocument();
    expect(screen.getByText('My Sales')).toBeInTheDocument();
  });

  it('PurchasesPage renders procurement summary, table, and PurchaseDetailsDrawer', async () => {
    const samplePurchase = {
      _id: 'pur-1',
      invoiceNumber: 'PUR-2026-1001',
      supplier: { _id: 'sup-1', supplierName: 'Shree Electronics' },
      purchaseDate: '2026-12-04T08:00:00.000Z',
      items: [{ productNameSnapshot: 'Neckband', quantity: 5, purchasePrice: 800, subtotal: 4000 }],
      totalAmount: 4000,
      paidAmount: 2000,
      paymentMethod: 'bank_transfer',
      paymentStatus: 'partial',
      status: 'completed',
    };

    purchaseService.getPurchases.mockResolvedValue({
      success: true,
      data: {
        purchases: [samplePurchase],
        summary: {
          todayPurchasesAmount: 4000,
          periodPurchasesAmount: 4000,
          completedCount: 1,
          verifiedPaidAmount: 2000,
          verifiedOutstandingAmount: 2000,
        },
        pagination: { total: 1, page: 1, pages: 1, limit: 10 },
      },
    });
    purchaseService.getPurchaseById.mockResolvedValue({
      success: true,
      data: { purchase: samplePurchase },
    });

    render(
      <MemoryRouter>
        <PurchasesPage />
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByText('PUR-2026-1001')).toBeInTheDocument();
    });

    fireEvent.click(screen.getByText('PUR-2026-1001'));
    await waitFor(() => {
      expect(screen.getByText('Order Value & Supplier Payments')).toBeInTheDocument();
    });
  });
});

