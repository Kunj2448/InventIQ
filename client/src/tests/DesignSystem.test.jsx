import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import '@testing-library/jest-dom/vitest';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { Select, Textarea, Checkbox, Switch } from '@/components/ui/FormControls';
import { StatusBadge } from '@/components/ui/StatusBadge';
import { Dialog } from '@/components/ui/Dialog';
import { ConfirmDialog } from '@/components/common/ConfirmDialog';
import { EmptyState } from '@/components/common/EmptyState';
import { ErrorCard } from '@/components/common/ErrorCard';
import { SkeletonCard } from '@/components/ui/Skeleton';
import { MetricCard } from '@/components/dashboard/MetricCard';
import { ThemeProvider, useTheme } from '@/context/ThemeContext';
import { ToastProvider, useToast } from '@/context/ToastContext';

function ThemeHarness() {
  const { theme, resolvedTheme, setTheme } = useTheme();
  return (
    <div>
      <span data-testid="theme-state">{`${theme}:${resolvedTheme}`}</span>
      <button onClick={() => setTheme('dark')}>Dark</button>
      <button onClick={() => setTheme('light')}>Light</button>
    </div>
  );
}

function ToastHarness() {
  const { toast } = useToast();
  return (
    <button onClick={() => toast({ variant: 'success', title: 'Saved', message: 'Record saved' })}>
      Notify
    </button>
  );
}

describe('Phase 6 Design System Primitives', () => {
  beforeEach(() => {
    localStorage.clear();
    document.documentElement.classList.remove('dark');
  });

  it('renders Button variants, disabled state, and loading state preventing duplicate clicks', () => {
    const onClick = vi.fn();
    const { rerender } = render(
      <Button variant="destructive" onClick={onClick}>
        Delete
      </Button>
    );
    const btn = screen.getByRole('button', { name: 'Delete' });
    fireEvent.click(btn);
    expect(onClick).toHaveBeenCalledTimes(1);

    rerender(
      <Button variant="primary" isLoading onClick={onClick}>
        Saving
      </Button>
    );
    const loadingBtn = screen.getByRole('button', { name: 'Saving' });
    expect(loadingBtn).toBeDisabled();
    expect(loadingBtn).toHaveAttribute('aria-busy', 'true');
  });

  it('associates Form labels, aria-invalid, and accessible error alerts', () => {
    render(
      <div>
        <Input label="Product SKU" required error="SKU is required" />
        <Select label="Unit" options={[{ value: 'pcs', label: 'Pieces' }]} />
        <Textarea label="Notes" helperText="Optional" />
        <Checkbox label="Enable tracking" />
        <Switch label="Active status" checked onCheckedChange={() => {}} />
      </div>
    );

    const skuInput = screen.getByLabelText(/Product SKU/i);
    expect(skuInput).toHaveAttribute('aria-invalid', 'true');
    expect(screen.getByRole('alert')).toHaveTextContent('SKU is required');
    expect(screen.getByLabelText('Unit')).toBeInTheDocument();
    expect(screen.getByLabelText('Notes')).toBeInTheDocument();
    expect(screen.getByLabelText('Enable tracking')).toBeInTheDocument();
    expect(screen.getByRole('switch', { name: 'Active status' })).toHaveAttribute('aria-checked', 'true');
  });

  it('renders StatusBadge for domain statuses with readable labels', () => {
    render(
      <div>
        <StatusBadge status="active" />
        <StatusBadge status="archived" />
        <StatusBadge status="cancelled" />
        <StatusBadge status="partial" />
        <StatusBadge status="low_stock" />
        <StatusBadge status="out_of_stock" />
      </div>
    );

    expect(screen.getByText('Active')).toBeInTheDocument();
    expect(screen.getByText('Archived')).toBeInTheDocument();
    expect(screen.getByText('Cancelled')).toBeInTheDocument();
    expect(screen.getByText('Partial')).toBeInTheDocument();
    expect(screen.getByText('Low Stock')).toBeInTheDocument();
    expect(screen.getByText('Out of Stock')).toBeInTheDocument();
  });

  it('manages Dialog & ConfirmDialog accessibility and Escape key dismissal', () => {
    const onClose = vi.fn();
    render(
      <Dialog isOpen title="Edit Item" onClose={onClose}>
        <input aria-label="Item Name" />
      </Dialog>
    );

    const dialog = screen.getByRole('dialog');
    expect(dialog).toHaveAttribute('aria-modal', 'true');
    expect(screen.getByText('Edit Item')).toBeInTheDocument();

    fireEvent.keyDown(document, { key: 'Escape' });
    expect(onClose).toHaveBeenCalledTimes(1);

    const onConfirm = vi.fn();
    render(
      <ConfirmDialog
        isOpen
        onClose={() => {}}
        onConfirm={onConfirm}
        title="Cancel Sale?"
        confirmText="Cancel Sale"
      />
    );
    fireEvent.click(screen.getByRole('button', { name: 'Cancel Sale' }));
    expect(onConfirm).toHaveBeenCalledTimes(1);
  });

  it('persists Light/Dark theme preference and updates documentElement', () => {
    render(
      <ThemeProvider>
        <ThemeHarness />
      </ThemeProvider>
    );

    expect(screen.getByTestId('theme-state')).toHaveTextContent('light:light');
    fireEvent.click(screen.getByRole('button', { name: 'Dark' }));
    expect(screen.getByTestId('theme-state')).toHaveTextContent('dark:dark');
    expect(document.documentElement.classList.contains('dark')).toBe(true);
    expect(localStorage.getItem('inventiq-theme')).toBe('dark');
  });

  it('renders Toast notifications, EmptyState, ErrorCard, Skeleton, and MetricCard Unavailable', async () => {
    render(
      <ToastProvider>
        <ToastHarness />
        <EmptyState title="Empty List" description="Nothing here" />
        <ErrorCard title="Load Failed" message="Network error" onRetry={() => {}} />
        <SkeletonCard />
        <MetricCard title="Gross Profit" value={null} />
      </ToastProvider>
    );

    fireEvent.click(screen.getByRole('button', { name: 'Notify' }));
    await waitFor(() => {
      expect(screen.getByRole('status')).toHaveTextContent('Record saved');
    });

    expect(screen.getByText('Empty List')).toBeInTheDocument();
    expect(screen.getByText('Load Failed')).toBeInTheDocument();
    expect(screen.getByText('Unavailable')).toBeInTheDocument();
  });
});

