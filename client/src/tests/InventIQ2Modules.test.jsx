import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import '@testing-library/jest-dom/vitest';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { SegmentedControl } from '@/components/ui/SegmentedControl';
import { QuantityControl } from '@/components/ui/QuantityControl';
import { ProductEditorPage } from '@/pages/products/ProductEditorPage';
import { PurchaseEditorPage } from '@/pages/purchases/PurchaseEditorPage';
import { RevenueTrendChart } from '@/components/dashboard/RevenueTrendChart';

vi.mock('@/context/ToastContext', () => ({
  useToast: () => ({ showToast: vi.fn() }),
}));

vi.mock('@/services/categoryService', () => ({
  default: { getCategoryOptions: vi.fn().mockResolvedValue({ success: true, data: { categories: [] } }) },
}));

vi.mock('@/services/supplierService', () => ({
  default: { getSupplierOptions: vi.fn().mockResolvedValue({ success: true, data: { suppliers: [] } }) },
}));

vi.mock('@/services/productService', () => ({
  default: {
    getProductById: vi.fn(),
    getProducts: vi.fn().mockResolvedValue({ success: true, data: { products: [] } }),
    createProduct: vi.fn().mockResolvedValue({ success: true }),
    updateProduct: vi.fn().mockResolvedValue({ success: true }),
  },
}));

vi.mock('@/services/purchaseService', () => ({
  default: { createPurchase: vi.fn().mockResolvedValue({ success: true }) },
}));

describe('InventIQ 2.0 Reconstructed Components & Editors', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('SegmentedControl toggles active option cleanly', () => {
    const onChange = vi.fn();
    render(
      <SegmentedControl
        ariaLabel="Mode"
        value="grid"
        onChange={onChange}
        options={[
          { value: 'grid', label: 'Grid' },
          { value: 'list', label: 'List' },
        ]}
      />
    );
    const listBtn = screen.getByRole('button', { name: 'List' });
    fireEvent.click(listBtn);
    expect(onChange).toHaveBeenCalledWith('list');
  });

  it('QuantityControl enforces min/max bounds and increments/decrements', () => {
    const onDec = vi.fn();
    const onInc = vi.fn();
    render(
      <QuantityControl
        value={2}
        min={1}
        max={2}
        itemName="USB Cable"
        onDecrement={onDec}
        onIncrement={onInc}
      />
    );
    fireEvent.click(screen.getByLabelText('Decrease quantity of USB Cable'));
    expect(onDec).toHaveBeenCalledTimes(1);
    expect(screen.getByLabelText('Increase quantity of USB Cable')).toBeDisabled();
  });

  it('ProductEditorPage validates required fields and shows unsaved indicator', async () => {
    render(
      <MemoryRouter initialEntries={['/products/new']}>
        <Routes>
          <Route path="/products/new" element={<ProductEditorPage />} />
        </Routes>
      </MemoryRouter>
    );

    expect(screen.getByText('New Product')).toBeInTheDocument();
    expect(screen.getByText('Ready to create')).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText(/Product Name/i), { target: { value: 'A' } });
    expect(screen.getByText('Unsaved changes')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Create Product' }));
    await waitFor(() => {
      expect(screen.getByText(/Product name must be at least 2 characters/i)).toBeInTheDocument();
    });
  });

  it('PurchaseEditorPage renders always-visible line-item empty state and disables submit until ready', () => {
    render(
      <MemoryRouter initialEntries={['/purchases/new']}>
        <Routes>
          <Route path="/purchases/new" element={<PurchaseEditorPage />} />
        </Routes>
      </MemoryRouter>
    );

    expect(screen.getByRole('heading', { name: 'Record Stock Receipt' })).toBeInTheDocument();
    expect(screen.getByText('No items added yet')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Record Stock Receipt' })).toBeDisabled();
  });

  it('RevenueTrendChart renders identical data across light and dark themes', () => {
    const sampleTrend = [
      { label: 'Dec 04', salesRevenue: 470, netSalesExclTax: 399, purchaseExpenditure: 0, grossProfit: 120, orders: 1 },
      { label: 'Dec 05', salesRevenue: 0, netSalesExclTax: 0, purchaseExpenditure: 0, grossProfit: 0, orders: 0 },
    ];

    const { rerender } = render(
      <div className="light">
        <RevenueTrendChart data={sampleTrend} isAdmin={false} />
      </div>
    );
    expect(screen.getByText('Daily Sales Performance')).toBeInTheDocument();

    rerender(
      <div className="dark">
        <RevenueTrendChart data={sampleTrend} isAdmin={false} />
      </div>
    );
    expect(screen.getByText('Daily Sales Performance')).toBeInTheDocument();
  });
});
