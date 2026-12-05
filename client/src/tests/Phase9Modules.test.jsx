import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import '@testing-library/jest-dom/vitest';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { ProductsPage } from '@/pages/products/ProductsPage';
import { CategoriesPage } from '@/pages/categories/CategoriesPage';
import { SuppliersPage } from '@/pages/suppliers/SuppliersPage';
import productService from '@/services/productService';
import categoryService from '@/services/categoryService';
import supplierService from '@/services/supplierService';

const mockUseAuth = vi.fn();
const mockShowToast = vi.fn();

vi.mock('@/context/AuthContext', () => ({
  useAuth: () => mockUseAuth(),
}));

vi.mock('@/context/ToastContext', () => ({
  useToast: () => ({ showToast: mockShowToast }),
}));

vi.mock('@/services/productService', () => {
  const api = {
    getProducts: vi.fn(),
    getProductById: vi.fn(),
    createProduct: vi.fn(),
    updateProduct: vi.fn(),
    archiveProduct: vi.fn(),
    restoreProduct: vi.fn(),
    bulkAction: vi.fn(),
    exportCsv: vi.fn(),
    deleteProduct: vi.fn(),
  };
  return { productService: api, default: api };
});

vi.mock('@/services/categoryService', () => {
  const api = {
    getCategories: vi.fn(),
    getCategoryOptions: vi.fn(),
    getCategoryById: vi.fn(),
    createCategory: vi.fn(),
    updateCategory: vi.fn(),
    deleteCategory: vi.fn(),
  };
  return { categoryService: api, default: api };
});

vi.mock('@/services/supplierService', () => {
  const api = {
    getSuppliers: vi.fn(),
    getSupplierOptions: vi.fn(),
    getSupplierById: vi.fn(),
    createSupplier: vi.fn(),
    updateSupplier: vi.fn(),
    deleteSupplier: vi.fn(),
  };
  return { supplierService: api, default: api };
});

const sampleProduct = {
  _id: 'prod-1',
  productName: 'boAt Rockerz 255 Pro+',
  sku: 'BOAT-255',
  barcode: '8904130801001',
  category: { _id: 'cat-1', categoryName: 'Audio & Earbuds' },
  supplier: { _id: 'sup-1', supplierName: 'Shree Electronics' },
  purchasePrice: 850,
  sellingPrice: 1299,
  stockQuantity: 3,
  minimumStock: 5,
  unit: 'pcs',
  status: 'active',
  isActive: true,
  updatedAt: '2026-12-04T10:00:00.000Z',
};

describe('Phase 9: Products, Categories & Suppliers Frontend Modules', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockUseAuth.mockReturnValue({
      user: { fullName: 'Kunj Vaghani', role: 'admin' },
      isAdmin: true,
      isStaff: false,
    });
    categoryService.getCategoryOptions.mockResolvedValue({
      success: true,
      data: { categories: [{ _id: 'cat-1', categoryName: 'Audio & Earbuds' }] },
    });
    supplierService.getSupplierOptions.mockResolvedValue({
      success: true,
      data: { suppliers: [{ _id: 'sup-1', supplierName: 'Shree Electronics' }] },
    });
  });

  it('respects dashboard drill-down ?status=low_stock URL parameter and renders Admin Products workspace', async () => {
    productService.getProducts.mockResolvedValue({
      success: true,
      data: {
        products: [sampleProduct],
        summary: {
          activeCount: 10,
          inStockCount: 7,
          lowStockCount: 2,
          outOfStockCount: 1,
          archivedCount: 0,
          inventoryCostValue: 50000,
        },
        pagination: { total: 1, page: 1, pages: 1, limit: 10 },
      },
    });
    productService.getProductById.mockResolvedValue({
      success: true,
      data: { product: sampleProduct, recentMovements: [] },
    });

    render(
      <MemoryRouter initialEntries={['/products?status=low_stock']}>
        <Routes>
          <Route path="/products" element={<ProductsPage />} />
        </Routes>
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getAllByText('boAt Rockerz 255 Pro+').length).toBeGreaterThan(0);
    });

    expect(productService.getProducts).toHaveBeenCalledWith(
      expect.objectContaining({ status: 'low_stock', page: 1, limit: 10 }),
      expect.any(Object)
    );
    expect(screen.getByText(/Inventory Cost:/i)).toBeInTheDocument();
    expect(screen.getByRole('tab', { name: /Low Stock/i })).toHaveAttribute('aria-selected', 'true');

    // Open row actions dropdown menu without runtime error
    fireEvent.click(screen.getByLabelText('Actions for boAt Rockerz 255 Pro+'));
    expect(screen.getByRole('menuitem', { name: /View Details/i })).toBeInTheDocument();
    expect(screen.getByRole('menuitem', { name: /Edit Product/i })).toBeInTheDocument();

    // Open details drawer
    fireEvent.click(screen.getAllByText('boAt Rockerz 255 Pro+')[0]);
    await waitFor(() => {
      expect(screen.getByText('Pricing & Valuation')).toBeInTheDocument();
    });
    expect(screen.getByText('Recent Inventory Movements')).toBeInTheDocument();
  });

  it('excludes Admin financial columns and creation actions on Staff Products view', async () => {
    mockUseAuth.mockReturnValue({
      user: { fullName: 'Priya Patel', role: 'staff' },
      isAdmin: false,
      isStaff: true,
    });
    productService.getProducts.mockResolvedValue({
      success: true,
      data: {
        products: [{ ...sampleProduct, purchasePrice: undefined, supplier: undefined }],
        summary: {
          activeCount: 10,
          inStockCount: 7,
          lowStockCount: 2,
          outOfStockCount: 1,
          archivedCount: 0,
        },
        pagination: { total: 1, page: 1, pages: 1, limit: 10 },
      },
    });

    render(
      <MemoryRouter initialEntries={['/products']}>
        <ProductsPage />
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getAllByText('boAt Rockerz 255 Pro+').length).toBeGreaterThan(0);
    });

    expect(screen.queryByRole('button', { name: /New Product/i })).not.toBeInTheDocument();
    expect(screen.queryByText(/Inventory Cost:/i)).not.toBeInTheDocument();
    expect(screen.queryByText('Cost Price')).not.toBeInTheDocument();
  });

  it('renders CategoriesPage summary, table, and CategoryDetailsDrawer with Products link', async () => {
    categoryService.getCategories.mockResolvedValue({
      success: true,
      data: {
        categories: [
          {
            _id: 'cat-1',
            categoryName: 'Audio & Earbuds',
            description: 'Wireless audio',
            productCount: 4,
            activeProductCount: 4,
            lowStockCount: 1,
            outOfStockCount: 0,
            inventoryCostValue: 12000,
            isActive: true,
            updatedAt: '2026-12-04T10:00:00.000Z',
          },
        ],
        summary: {
          totalCategories: 1,
          activeCategories: 1,
          inactiveCategories: 0,
          totalProducts: 4,
          lowStockProducts: 1,
          outOfStockProducts: 0,
          inventoryCostValue: 12000,
        },
        pagination: { total: 1, page: 1, pages: 1, limit: 10 },
      },
    });
    categoryService.getCategoryById.mockResolvedValue({
      success: true,
      data: {
        category: {
          _id: 'cat-1',
          categoryName: 'Audio & Earbuds',
          isActive: true,
          health: { totalProducts: 4, inStockCount: 3, lowStockCount: 1, outOfStockCount: 0 },
        },
        products: [sampleProduct],
        productsPagination: { total: 1, page: 1, pages: 1, limit: 8 },
      },
    });

    render(
      <MemoryRouter initialEntries={['/categories']}>
        <CategoriesPage />
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByText('Audio & Earbuds')).toBeInTheDocument();
    });

    fireEvent.click(screen.getByText('Audio & Earbuds'));
    await waitFor(() => {
      expect(screen.getByText('Filter in Products')).toBeInTheDocument();
    });
  });

  it('renders SuppliersPage summary, table, and SupplierDetailsDrawer with paginated purchases', async () => {
    supplierService.getSuppliers.mockResolvedValue({
      success: true,
      data: {
        suppliers: [
          {
            _id: 'sup-1',
            supplierName: 'Shree Electronics',
            contactPerson: 'Rajesh Patel',
            phone: '+91 98250 11223',
            email: 'shree@electronics.in',
            city: 'Surat',
            productsSuppliedCount: 5,
            totalPurchasesCount: 12,
            totalPurchasesAmount: 45000,
            lastPurchaseDate: '2026-12-03T10:00:00.000Z',
            isActive: true,
          },
        ],
        summary: {
          totalSuppliers: 1,
          activeSuppliers: 1,
          inactiveSuppliers: 0,
          suppliersWithRecentPurchases: 1,
          periodExpenditure30d: 45000,
        },
        pagination: { total: 1, page: 1, pages: 1, limit: 10 },
      },
    });
    supplierService.getSupplierById.mockResolvedValue({
      success: true,
      data: {
        supplier: {
          _id: 'sup-1',
          supplierName: 'Shree Electronics',
          contactPerson: 'Rajesh Patel',
          phone: '+91 98250 11223',
          email: 'shree@electronics.in',
          address: 'Ring Road',
          isActive: true,
          productsSuppliedCount: 1,
          totalPurchasesCount: 12,
          totalPurchasesAmount: 45000,
          productsSupplied: [sampleProduct],
          purchasesHistory: [
            {
              _id: 'pur-1',
              invoiceNumber: 'PUR-2026-101',
              purchaseDate: '2026-12-03T10:00:00.000Z',
              totalAmount: 15000,
              paymentStatus: 'paid',
              items: [{}],
            },
          ],
          purchasesPagination: { total: 12, page: 1, pages: 2, limit: 8 },
        },
      },
    });

    render(
      <MemoryRouter initialEntries={['/suppliers']}>
        <SuppliersPage />
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByText('Shree Electronics')).toBeInTheDocument();
    });

    fireEvent.click(screen.getByText('Shree Electronics'));
    await waitFor(() => {
      expect(screen.getByText('Lifetime Procurement Summary')).toBeInTheDocument();
    });
    expect(screen.getByText('PUR-2026-101')).toBeInTheDocument();
  });
});
