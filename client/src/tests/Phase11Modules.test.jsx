import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import '@testing-library/jest-dom/vitest';
import { MemoryRouter } from 'react-router-dom';
import { pluralize, formatCount } from '@/utils/formatters';
import { PurchasesPage } from '@/pages/purchases/PurchasesPage';
import { POSPage } from '@/pages/pos/POSPage';

const mockShowToast = vi.fn();

vi.mock('@/context/ToastContext', () => ({
  useToast: () => ({ showToast: mockShowToast, toast: mockShowToast }),
}));

vi.mock('@/context/AuthContext', () => ({
  useAuth: () => ({ isAdmin: true, user: { fullName: 'Admin User', role: 'admin' } }),
}));

vi.mock('@/hooks/useBusinessIdentity', () => ({
  useBusinessIdentity: () => ({ businessName: 'InventIQ Retail', currencySymbol: '₹' }),
}));

vi.mock('@/components/layout/ThemeSwitcher', () => ({
  ThemeSwitcher: () => <div data-testid="theme-switcher" />,
}));

vi.mock('@/components/sales/ReceiptModal', () => ({
  ReceiptModal: ({ isOpen, sale, saleId }) =>
    isOpen ? <div data-testid="receipt-modal">Receipt:{sale?.invoiceNumber || saleId}</div> : null,
}));

vi.mock('@/services/purchaseService', () => ({
  default: {
    getPurchases: vi.fn().mockResolvedValue({
      success: true,
      data: {
        purchases: [
          {
            _id: 'pur-legacy-1',
            invoiceNumber: 'PUR-LEGACY-01',
            purchaseDate: '2026-10-01T10:00:00Z',
            supplier: { supplierName: 'Legacy Supplier' },
            items: [{ quantity: 2 }],
            totalAmount: 5000,
            paymentStatus: 'partial',
            paidAmount: null,
            status: 'completed',
          },
        ],
        summary: {
          todayPurchasesAmount: 0,
          periodPurchasesAmount: 190650,
          verifiedPaidAmount: 155450,
          verifiedOutstandingAmount: 0,
          unverifiedPaymentCount: 1,
          unverifiedPartialAmount: 35200,
        },
        pagination: { page: 1, limit: 15, totalCount: 1, totalPages: 1 },
      },
    }),
    recordPayment: vi.fn(),
    cancelPurchase: vi.fn(),
  },
}));

vi.mock('@/services/productService', () => ({
  default: {
    getProducts: vi.fn().mockResolvedValue({
      success: true,
      data: {
        products: [
          {
            _id: 'prod-1',
            productName: 'Wireless Mouse',
            sku: 'MOU-01',
            sellingPrice: 500,
            stockQuantity: 10,
            unit: 'pcs',
            isActive: true,
            status: 'active',
          },
        ],
      },
    }),
  },
}));

vi.mock('@/services/categoryService', () => ({
  default: {
    getCategoryOptions: vi.fn().mockResolvedValue({ success: true, data: { categories: [] } }),
  },
}));

const mockCreateSale = vi.fn();
vi.mock('@/services/saleService', () => ({
  default: {
    createSale: (...args) => mockCreateSale(...args),
    getSaleById: vi.fn(),
  },
}));

describe('Phase 11 Frontend Regressions', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    window.localStorage.clear();
  });

  it('pluralize and formatCount handle 0, 1, and multiple items cleanly', () => {
    expect(pluralize(0, 'bill')).toBe('bills');
    expect(pluralize(1, 'bill')).toBe('bill');
    expect(pluralize(2, 'bill')).toBe('bills');
    expect(formatCount(1, 'unit')).toBe('1 unit');
    expect(formatCount(1, 'completed order')).toBe('1 completed order');
    expect(formatCount(5, 'invoice')).toBe('5 invoices');
  });

  it('PurchasesPage shows Verified Paid / Verified Outstanding / Purchase Value with Unverified Payments and blocks Record Payment on legacy unverified partial rows', async () => {
    render(
      <MemoryRouter>
        <PurchasesPage />
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByText(/Verified Paid:/i)).toBeInTheDocument();
    });
    expect(screen.getByText(/Verified Outstanding:/i)).toBeInTheDocument();
    expect(screen.getByText(/Purchase Value with Unverified Payments:/i)).toBeInTheDocument();

    const actionBtn = screen.getByRole('button', { name: /Actions for PUR-LEGACY-01/i });
    fireEvent.click(actionBtn);
    expect(screen.getByText('View Details')).toBeInTheDocument();
    expect(screen.queryByText('Record Payment')).not.toBeInTheDocument();
  });

  it('POSPage isolates post-commit showToast failure so committed sale still opens receipt and clears cart without checkoutError', async () => {
    mockCreateSale.mockResolvedValueOnce({
      success: true,
      data: {
        sale: {
          _id: 'sale-100',
          invoiceNumber: 'INV-2026-100',
          totalAmount: 500,
        },
      },
    });
    mockShowToast.mockImplementationOnce(() => {
      throw new Error('Toast failure');
    });

    const consoleErrorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});

    render(
      <MemoryRouter>
        <POSPage />
      </MemoryRouter>
    );

    const productBtn = await screen.findByText('Wireless Mouse');
    fireEvent.click(productBtn);

    fireEvent.change(screen.getByLabelText(/Cash Tendered/i), { target: { value: '500' } });

    const reviewBtn = screen.getByRole('button', { name: /Complete Sale ·/i });
    fireEvent.click(reviewBtn);

    const confirmBtn = await screen.findByRole('button', { name: /Confirm & Complete Sale/i });
    fireEvent.click(confirmBtn);

    await waitFor(() => {
      expect(screen.getByTestId('receipt-modal')).toHaveTextContent('Receipt:sale-100');
    });
    expect(screen.queryByText('Toast failure')).not.toBeInTheDocument();
    expect(screen.queryByText('Failed to complete sale.')).not.toBeInTheDocument();

    consoleErrorSpy.mockRestore();
  });
});
